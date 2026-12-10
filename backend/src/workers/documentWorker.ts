import { Worker } from "bullmq";
import { pathToFileURL } from "node:url";
import "dotenv/config";
import { connectDB, disconnectDB } from "../config/db.js";
import { DOCUMENT_INGESTION_QUEUE, type DocumentIngestionJobData } from "../infrastructure/queue/queueTypes.js";
import { getBullMQRedisConnection } from "../infrastructure/queue/redisConnection.js";
import { markDocumentFailedIfStillOwned } from "../modules/ingestion/chunkRepository.js";
import { documentIngestionProcessor } from "./processors/documentIngestionProcessor.js";

let workerInstance: Worker<DocumentIngestionJobData> | null = null;
let workerReady = false;

export function startDocumentWorker(): Worker<DocumentIngestionJobData> {
  if (workerInstance) {
    return workerInstance;
  }

  workerInstance = new Worker<DocumentIngestionJobData>(
    DOCUMENT_INGESTION_QUEUE,
    documentIngestionProcessor,
    {
      connection: getBullMQRedisConnection(),
      concurrency: 2,
      lockDuration: 120_000,
      lockRenewTime: 30_000,
      stalledInterval: 60_000,
      maxStalledCount: 2,
    }
  );

  workerInstance.on("ready", () => {
    workerReady = true;
    console.info("[BullMQ Worker] Document ingestion worker ready");
  });

  workerInstance.on("closed", () => {
    workerReady = false;
  });

  workerInstance.on("lockRenewalFailed", (jobIds) => {
    for (const jobId of jobIds) {
      console.warn(
        `[BullMQ Worker] Lock renewal failed for job ${jobId}; aborting active execution.`
      );
      workerInstance?.cancelJob(jobId, `Lock renewal failed for job ${jobId}`);
    }
  });

  workerInstance.on("failed", (job, err) => {
    console.error(
      `[BullMQ Worker] Job ${job?.id ?? "unknown"} failed:`,
      err.message
    );

    if (job?.data?.documentId) {
      const maxAttempts = job.opts.attempts ?? 1;
      const isTerminal =
        err.name === "UnrecoverableError" ||
        err.message.toLowerCase().includes("stalled") ||
        job.attemptsMade >= maxAttempts;

      if (isTerminal) {
        void markDocumentFailedIfStillOwned({
          documentId: job.data.documentId,
          jobId: job.id,
          errorMessage: err.message.slice(0, 480),
        }).catch((dbErr) => {
          console.warn(
            "[BullMQ Worker] Failed to mark terminal job failure in MongoDB:",
            dbErr instanceof Error ? dbErr.message : dbErr
          );
        });
      }
    }
  });

  workerInstance.on("error", (err) => {
    // BullMQ emits job-level lock errors on "error" even when Redis is connected;
    // do not permanently poison workerReady unless the worker actually closes.
    console.warn("[BullMQ Worker] Error:", err.message);
  });

  return workerInstance;
}

export function cancelActiveWorkerJob(
  jobId?: string,
  reason = "Cancelled"
): boolean {
  if (!jobId || !workerInstance) return false;
  return workerInstance.cancelJob(jobId, reason);
}

export async function stopDocumentWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close().catch(() => {});
    workerInstance = null;
    workerReady = false;
  }
}

export function getWorkerHealth() {
  const isRunning = workerInstance ? workerInstance.isRunning() : false;
  return {
    status: workerReady && isRunning ? "up" : "down",
    isRunning,
    isPaused: workerInstance ? workerInstance.isPaused() : false,
  };
}

// Allows running as a standalone Node.js worker process (`tsx src/workers/documentWorker.ts`)
const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  (async () => {
    await connectDB();
    startDocumentWorker();

    const shutdown = async () => {
      console.info("[BullMQ Worker] Shutting down...");
      await stopDocumentWorker();
      await disconnectDB();
      process.exit(0);
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  })().catch((err) => {
    console.error("[BullMQ Worker] Fatal startup error:", err);
    process.exit(1);
  });
}
