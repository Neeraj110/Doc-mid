import { Types, type ClientSession } from "mongoose";
import { withMongoTransaction } from "../../config/db.js";
import { DocumentChunkModel } from "../../models/documentChunkModel.js";
import {
  DocumentModel,
  type DocumentProcessingStatus,
  type DocumentRecord,
  type DocumentVisibility,
  type SupportedFileType,
} from "../../models/documentModel.js";
import { OutboxEventModel } from "../../models/outboxEventModel.js";
import {
  UploadSessionModel,
  type IUploadPart,
  type UploadSessionDocument,
  type UploadSessionStatus,
} from "../../models/uploadSessionModel.js";
import { UsageLogModel } from "../../models/usageLogModel.js";
import { UserModel } from "../../models/userModel.js";
import { ApiError } from "../../utils/apiError.js";
import type { ListDocumentsQuery, UploadedPartInput } from "./documentTypes.js";

export async function reserveStorageAndCreateSession(params: {
  documentId: Types.ObjectId;
  ownerId: string;
  maxUserQuotaBytes: number;
  title: string;
  originalName: string;
  fileType: SupportedFileType;
  mimeType: string;
  sizeBytes: number;
  checksumSha256?: string;
  storageBucket: string;
  storageKey: string;
  visibility: DocumentVisibility;
  tags: string[];
  uploadId: string;
  chunkSizeBytes: number;
  totalParts: number;
  expiresAt: Date;
}): Promise<{
  document: DocumentRecord;
  uploadSession: UploadSessionDocument;
}> {
  const ownerObjectId = new Types.ObjectId(params.ownerId);

  return withMongoTransaction(async (session?: ClientSession) => {
    const reservedUser = await UserModel.findOneAndUpdate(
      {
        _id: ownerObjectId,
        isActive: true,
        $expr: {
          $lte: [
            {
              $add: [
                "$storageUsedBytes",
                { $ifNull: ["$reservedStorageBytes", 0] },
                params.sizeBytes,
              ],
            },
            params.maxUserQuotaBytes,
          ],
        },
      },
      { $inc: { reservedStorageBytes: params.sizeBytes } },
      { returnDocument: "after", session }
    );

    if (!reservedUser) {
      throw new ApiError(
        413,
        "Storage quota exceeded. Delete unused documents or contact support."
      );
    }

    let createdDocId: Types.ObjectId | undefined;
    try {
      const [document] = await DocumentModel.create(
        [
          {
            _id: params.documentId,
            ownerId: ownerObjectId,
            title: params.title,
            originalName: params.originalName,
            fileType: params.fileType,
            mimeType: params.mimeType,
            sizeBytes: params.sizeBytes,
            checksumSha256: params.checksumSha256,
            storageProvider: "s3",
            storageBucket: params.storageBucket,
            storageKey: params.storageKey,
            visibility: params.visibility,
            tags: params.tags,
            status: "uploading",
            processingProgress: 0,
          },
        ],
        { session }
      );
      createdDocId = document._id;

      const [uploadSession] = await UploadSessionModel.create(
        [
          {
            userId: ownerObjectId,
            documentId: params.documentId,
            uploadId: params.uploadId,
            storageProvider: "s3",
            storageBucket: params.storageBucket,
            storageKey: params.storageKey,
            fileName: params.originalName,
            fileType: params.fileType,
            mimeType: params.mimeType,
            totalSizeBytes: params.sizeBytes,
            chunkSizeBytes: params.chunkSizeBytes,
            totalParts: params.totalParts,
            parts: [],
            uploadedBytes: 0,
            status: "initiated",
            expiresAt: params.expiresAt,
          },
        ],
        { session }
      );

      return { document, uploadSession };
    } catch (error) {
      // Compensating cleanup if running without replica-set transactions
      if (!session) {
        await Promise.all([
          createdDocId
            ? DocumentModel.deleteOne({ _id: createdDocId }).catch(() => {})
            : Promise.resolve(),
          releaseReservedQuota(params.ownerId, params.sizeBytes).catch(() => {}),
        ]);
      }
      throw error;
    }
  });
}

export async function releaseReservedQuota(
  ownerId: string,
  sizeBytes: number,
  session?: ClientSession
): Promise<void> {
  await UserModel.updateOne(
    { _id: new Types.ObjectId(ownerId) },
    [
      {
        $set: {
          reservedStorageBytes: {
            $max: [
              0,
              {
                $subtract: [
                  { $ifNull: ["$reservedStorageBytes", 0] },
                  sizeBytes,
                ],
              },
            ],
          },
        },
      },
    ],
    { session, updatePipeline: true }
  );
}

export async function findOwnedDocumentById(
  documentId: string,
  ownerId: string
): Promise<DocumentRecord | null> {
  return DocumentModel.findOne({
    _id: new Types.ObjectId(documentId),
    ownerId: new Types.ObjectId(ownerId),
    isDeleted: false,
  });
}

export async function findUploadSessionByDocumentId(
  documentId: string,
  userId: string
): Promise<UploadSessionDocument | null> {
  return UploadSessionModel.findOne({
    documentId: new Types.ObjectId(documentId),
    userId: new Types.ObjectId(userId),
  }).sort({ createdAt: -1 });
}

export async function markSessionInProgress(
  sessionId: Types.ObjectId
): Promise<void> {
  await UploadSessionModel.updateOne(
    { _id: sessionId, status: "initiated" },
    { $set: { status: "in_progress" } }
  );
}

/**
 * Race-safe part recording using optimistic concurrency retry loop so parallel
 * part completions from the browser never overwrite each other.
 */
export async function recordUploadedPartsAtomically(
  sessionId: Types.ObjectId,
  incomingParts: UploadedPartInput[]
): Promise<{
  parts: IUploadPart[];
  uploadedBytes: number;
  uploadProgress: number;
}> {
  const MAX_RETRIES = 4;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    const session = await UploadSessionModel.findById(sessionId);
    if (!session) {
      throw ApiError.notFound("Upload session not found.");
    }

    if (session.status !== "initiated" && session.status !== "in_progress") {
      throw ApiError.badRequest(
        `Upload session is ${session.status} and cannot record parts.`
      );
    }

    const partMap = new Map<number, IUploadPart>();
    for (const existing of session.parts) {
      partMap.set(existing.partNumber, existing);
    }

    const now = new Date();
    for (const part of incomingParts) {
      partMap.set(part.partNumber, {
        partNumber: part.partNumber,
        etag: part.etag.trim().replace(/^"+|"+$/g, ""),
        sizeBytes: part.sizeBytes,
        uploadedAt: now,
      });
    }

    const mergedParts = Array.from(partMap.values()).sort(
      (a, b) => a.partNumber - b.partNumber
    );
    const uploadedBytes = mergedParts.reduce((sum, p) => sum + p.sizeBytes, 0);
    const uploadProgress = Math.min(
      99,
      Math.round((uploadedBytes / Math.max(1, session.totalSizeBytes)) * 100)
    );

    const updated = await UploadSessionModel.findOneAndUpdate(
      {
        _id: session._id,
        updatedAt: session.updatedAt,
        status: { $in: ["initiated", "in_progress"] },
      },
      {
        $set: {
          parts: mergedParts,
          uploadedBytes,
          status: "in_progress",
        },
      },
      { returnDocument: "after" }
    );

    if (updated) {
      if (session.documentId) {
        await DocumentModel.updateOne(
          { _id: session.documentId, status: "uploading" },
          { $set: { processingProgress: uploadProgress } }
        );
      }
      return { parts: mergedParts, uploadedBytes, uploadProgress };
    }
  }

  throw ApiError.conflict("Concurrent upload update detected. Please retry.");
}

export async function claimUploadSessionForCompletion(
  documentId: string,
  userId: string
): Promise<UploadSessionDocument | null> {
  return UploadSessionModel.findOneAndUpdate(
    {
      documentId: new Types.ObjectId(documentId),
      userId: new Types.ObjectId(userId),
      status: { $in: ["initiated", "in_progress"] },
    },
    { $set: { status: "completing" satisfies UploadSessionStatus } },
    { returnDocument: "after" }
  );
}

export async function claimUploadSessionForAbort(
  documentId: string,
  userId: string
): Promise<UploadSessionDocument | null> {
  return UploadSessionModel.findOneAndUpdate(
    {
      documentId: new Types.ObjectId(documentId),
      userId: new Types.ObjectId(userId),
      status: { $in: ["initiated", "in_progress"] },
    },
    { $set: { status: "aborting" satisfies UploadSessionStatus } },
    { returnDocument: "after" }
  );
}

export async function setUploadSessionStatus(
  sessionId: Types.ObjectId,
  status: UploadSessionStatus
): Promise<void> {
  await UploadSessionModel.updateOne({ _id: sessionId }, { $set: { status } });
}

export async function revertCompletionLockIfCompleting(
  sessionId: Types.ObjectId
): Promise<void> {
  await UploadSessionModel.updateOne(
    { _id: sessionId, status: "completing" },
    { $set: { status: "in_progress" } }
  );
}

export async function finalizeCompletedUpload(params: {
  sessionId: Types.ObjectId;
  documentId: Types.ObjectId;
  ownerId: string;
  sizeBytes: number;
  parts: IUploadPart[];
}): Promise<{ document: DocumentRecord; outboxId: Types.ObjectId }> {
  const now = new Date();
  const ownerObjectId = new Types.ObjectId(params.ownerId);
  const uploadedBytes = params.parts.reduce((sum, p) => sum + p.sizeBytes, 0);

  return withMongoTransaction(async (session?: ClientSession) => {
    // Idempotency guard: only transition from `completing` -> `completed` once
    const updatedSession = await UploadSessionModel.findOneAndUpdate(
      { _id: params.sessionId, status: "completing" },
      {
        $set: {
          status: "completed",
          parts: params.parts,
          uploadedBytes,
          completedAt: now,
        },
      },
      { returnDocument: "after", session }
    );

    if (!updatedSession) {
      throw ApiError.conflict("Upload completion already processed.");
    }

    const updatedDoc = await DocumentModel.findOneAndUpdate(
      { _id: params.documentId, ownerId: ownerObjectId },
      {
        $set: {
          status: "queued" satisfies DocumentProcessingStatus,
          processingProgress: 0,
        },
        $unset: {
          jobId: "",
          activeIngestionRunId: "",
          ingestionLeaseExpiresAt: "",
          errorMessage: "",
        },
      },
      { returnDocument: "after", session }
    );

    if (!updatedDoc) {
      throw ApiError.notFound("Document not found.");
    }

    await UserModel.updateOne(
      { _id: ownerObjectId },
      [
        {
          $set: {
            documentCount: { $add: ["$documentCount", 1] },
            storageUsedBytes: { $add: ["$storageUsedBytes", params.sizeBytes] },
            reservedStorageBytes: {
              $max: [
                0,
                {
                  $subtract: [
                    { $ifNull: ["$reservedStorageBytes", 0] },
                    params.sizeBytes,
                  ],
                },
              ],
            },
          },
        },
      ],
      { session, updatePipeline: true }
    );

    await UsageLogModel.create(
      [
        {
          userId: ownerObjectId,
          documentId: params.documentId,
          action: "document_upload",
          storageBytesDelta: params.sizeBytes,
          status: "success",
        },
      ],
      { session }
    );

    const [outboxEvent] = await OutboxEventModel.create(
      [
        {
          eventType: "document.ingestion",
          aggregateId: params.documentId,
          payload: {
            documentId: params.documentId.toString(),
            ownerId: params.ownerId,
          },
          status: "pending",
          attempts: 0,
          nextAttemptAt: new Date(now.getTime() + 10_000),
        },
      ],
      { session }
    );

    return { document: updatedDoc, outboxId: outboxEvent._id };
  });
}

export async function failInvalidCompletedUpload(params: {
  sessionId: Types.ObjectId;
  documentId: Types.ObjectId;
  ownerId: string;
  sizeBytes: number;
  reason: string;
}): Promise<void> {
  await withMongoTransaction(async (session?: ClientSession) => {
    await Promise.all([
      UploadSessionModel.updateOne(
        { _id: params.sessionId },
        { $set: { status: "aborted" } },
        { session }
      ),
      DocumentModel.updateOne(
        { _id: params.documentId, ownerId: new Types.ObjectId(params.ownerId) },
        {
          $set: {
            status: "failed",
            errorMessage: params.reason,
            isDeleted: true,
            deletedAt: new Date(),
          },
        },
        { session }
      ),
      releaseReservedQuota(params.ownerId, params.sizeBytes, session),
    ]);
  });
}

export async function abortUploadSessionAndDocument(params: {
  sessionId: Types.ObjectId;
  documentId: Types.ObjectId;
  ownerId: string;
  sizeBytes: number;
  status?: "aborted" | "expired";
}): Promise<void> {
  const now = new Date();
  const targetStatus = params.status ?? "aborted";

  await withMongoTransaction(async (session?: ClientSession) => {
    await Promise.all([
      UploadSessionModel.updateOne(
        { _id: params.sessionId },
        { $set: { status: targetStatus } },
        { session }
      ),
      DocumentModel.updateOne(
        { _id: params.documentId, ownerId: new Types.ObjectId(params.ownerId) },
        {
          $set: {
            status: "failed",
            errorMessage:
              targetStatus === "expired"
                ? "Upload session expired"
                : "Upload aborted by user",
            isDeleted: true,
            deletedAt: now,
          },
        },
        { session }
      ),
      releaseReservedQuota(params.ownerId, params.sizeBytes, session),
    ]);
  });
}

export async function markOutboxDispatched(
  outboxId: Types.ObjectId,
  documentId: Types.ObjectId,
  jobId?: string
): Promise<void> {
  await Promise.all([
    OutboxEventModel.updateOne(
      { _id: outboxId },
      {
        $set: { status: "dispatched", dispatchedAt: new Date() },
        $inc: { attempts: 1 },
      }
    ),
    jobId
      ? DocumentModel.updateOne({ _id: documentId }, { $set: { jobId } })
      : Promise.resolve(),
  ]);
}

export async function recordOutboxFailure(
  outboxId: Types.ObjectId,
  errorMessage: string
): Promise<void> {
  await OutboxEventModel.updateOne(
    { _id: outboxId },
    {
      $inc: { attempts: 1 },
      $set: {
        lastError: errorMessage.slice(0, 480),
        nextAttemptAt: new Date(Date.now() + 15_000),
      },
    }
  );
}

export async function listOwnedDocuments(
  ownerId: string,
  query: ListDocumentsQuery
): Promise<{ items: DocumentRecord[]; total: number }> {
  const filter: Record<string, unknown> = {
    ownerId: new Types.ObjectId(ownerId),
    isDeleted: false,
  };

  if (query.type) filter.fileType = query.type;
  if (query.status) {
    if (query.status === "ready") {
      filter.status = "indexed";
    } else if (query.status === "processing") {
      filter.status = {
        $in: [
          "pending",
          "uploading",
          "queued",
          "extracting",
          "chunking",
          "embedding",
        ],
      };
    } else {
      filter.status = query.status;
    }
  }
  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { originalName: { $regex: escaped, $options: "i" } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    DocumentModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    DocumentModel.countDocuments(filter),
  ]);

  return { items, total };
}

export async function setDocumentJobId(
  documentId: Types.ObjectId,
  jobId: string
): Promise<DocumentRecord | null> {
  return DocumentModel.findByIdAndUpdate(
    documentId,
    { $set: { jobId } },
    { returnDocument: "after" }
  );
}

export async function markDocumentQueuedForRetry(
  documentId: Types.ObjectId,
  ownerId: string,
  jobId?: string
): Promise<DocumentRecord | null> {
  return DocumentModel.findOneAndUpdate(
    { _id: documentId, ownerId: new Types.ObjectId(ownerId) },
    {
      $set: {
        status: "queued" satisfies DocumentProcessingStatus,
        processingProgress: 0,
        ...(jobId ? { jobId } : {}),
      },
      $unset: {
        errorMessage: "",
        activeIngestionRunId: "",
        ingestionLeaseExpiresAt: "",
      },
    },
    { returnDocument: "after" }
  );
}

export async function markDocumentCancelled(
  documentId: Types.ObjectId,
  ownerId: string
): Promise<DocumentRecord | null> {
  return DocumentModel.findOneAndUpdate(
    { _id: documentId, ownerId: new Types.ObjectId(ownerId) },
    {
      $set: {
        status: "failed" satisfies DocumentProcessingStatus,
        errorMessage: "Cancelled by user",
      },
      $unset: {
        activeIngestionRunId: "",
        ingestionLeaseExpiresAt: "",
      },
    },
    { returnDocument: "after" }
  );
}

export async function deleteOwnedDocumentAndChunks(params: {
  document: DocumentRecord;
  ownerId: string;
  sessionId?: Types.ObjectId;
}): Promise<void> {
  const now = new Date();
  const docId = params.document._id;
  const ownerObjectId = new Types.ObjectId(params.ownerId);

  const wasCountedInQuota =
    params.document.status !== "pending" &&
    params.document.status !== "uploading";

  await withMongoTransaction(async (session?: ClientSession) => {
    await Promise.all([
      DocumentChunkModel.deleteMany(
        { documentId: docId, ownerId: ownerObjectId },
        { session }
      ),
      DocumentModel.updateOne(
        { _id: docId, ownerId: ownerObjectId },
        { $set: { isDeleted: true, deletedAt: now } },
        { session }
      ),
      params.sessionId
        ? UploadSessionModel.updateOne(
            {
              _id: params.sessionId,
              status: { $in: ["initiated", "in_progress"] },
            },
            { $set: { status: "aborted" } },
            { session }
          )
        : Promise.resolve(),
    ]);

    if (wasCountedInQuota) {
      await UserModel.updateOne(
        { _id: ownerObjectId },
        [
          {
            $set: {
              documentCount: {
                $max: [0, { $subtract: ["$documentCount", 1] }],
              },
              storageUsedBytes: {
                $max: [
                  0,
                  {
                    $subtract: ["$storageUsedBytes", params.document.sizeBytes],
                  },
                ],
              },
            },
          },
        ],
        { session, updatePipeline: true }
      );
    } else {
      await releaseReservedQuota(
        params.ownerId,
        params.document.sizeBytes,
        session
      );
    }
  });
}
