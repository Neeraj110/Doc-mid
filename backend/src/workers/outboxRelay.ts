import { enqueueDocumentIngestion } from "../infrastructure/queue/documentQueue.js";
import { abortMultipartUpload } from "../infrastructure/storage/s3StorageService.js";
import { DocumentModel } from "../models/documentModel.js";
import { OutboxEventModel } from "../models/outboxEventModel.js";
import { UploadSessionModel } from "../models/uploadSessionModel.js";
import {
  abortUploadSessionAndDocument,
  markOutboxDispatched,
  recordOutboxFailure,
} from "../modules/documents/documentRepository.js";

let relayTimer: ReturnType<typeof setInterval> | null = null;
let isRunningCycle = false;

async function dispatchPendingOutboxEvents(): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    const now = new Date();
    // Atomically claim one pending event with a 60s lease so concurrent relays/completions don't double-enqueue
    const event = await OutboxEventModel.findOneAndUpdate(
      {
        status: "pending",
        nextAttemptAt: { $lte: now },
      },
      {
        $set: { nextAttemptAt: new Date(now.getTime() + 60_000) },
      },
      {
        sort: { createdAt: 1 },
        returnDocument: "after",
      }
    );

    if (!event) {
      break;
    }

    if (event.attempts >= 10) {
      await OutboxEventModel.updateOne(
        { _id: event._id },
        { $set: { status: "failed" } }
      );
      continue;
    }

    try {
      const doc = await DocumentModel.findOne({
        _id: event.aggregateId,
        isDeleted: false,
      }).select("jobId status");

      if (!doc || doc.status === "indexed" || doc.jobId) {
        await markOutboxDispatched(event._id, event.aggregateId, doc?.jobId);
        continue;
      }

      const jobId = await enqueueDocumentIngestion(event.payload);
      await markOutboxDispatched(event._id, event.aggregateId, jobId);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : "Outbox enqueue failed";
      await recordOutboxFailure(event._id, msg);
    }
  }
}

async function reconcileExpiredUploadSessions(): Promise<void> {
  const expiredSessions = await UploadSessionModel.find({
    status: { $in: ["initiated", "in_progress"] },
    expiresAt: { $lte: new Date() },
  }).limit(20);

  for (const session of expiredSessions) {
    try {
      await abortMultipartUpload({
        key: session.storageKey,
        uploadId: session.uploadId,
      });

      if (session.documentId) {
        await abortUploadSessionAndDocument({
          sessionId: session._id,
          documentId: session.documentId,
          ownerId: session.userId.toString(),
          sizeBytes: session.totalSizeBytes,
          status: "expired",
        });
      } else {
        await UploadSessionModel.updateOne(
          { _id: session._id },
          { $set: { status: "expired" } }
        );
      }
    } catch (error) {
      console.warn(
        `[OutboxRelay] Failed to reconcile expired upload session ${session._id.toString()}:`,
        error instanceof Error ? error.message : error
      );
    }
  }
}

export async function runReconciliationCycle(): Promise<void> {
  if (isRunningCycle) return;
  isRunningCycle = true;
  try {
    await dispatchPendingOutboxEvents();
    await reconcileExpiredUploadSessions();
  } finally {
    isRunningCycle = false;
  }
}

export function startOutboxRelay(intervalMs = 15_000): void {
  if (relayTimer) return;
  relayTimer = setInterval(() => {
    void runReconciliationCycle();
  }, intervalMs);
}

export function stopOutboxRelay(): void {
  if (relayTimer) {
    clearInterval(relayTimer);
    relayTimer = null;
  }
}
