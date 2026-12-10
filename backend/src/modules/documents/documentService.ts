import path from "node:path";
import { Types } from "mongoose";
import { getAppConfig } from "../../config/env.js";
import {
  cancelDocumentIngestionJob,
  createDocumentJobId,
  enqueueDocumentIngestion,
  getIngestionJobState,
} from "../../infrastructure/queue/documentQueue.js";
import { cancelActiveWorkerJob } from "../../workers/documentWorker.js";
import { markDocumentFailedIfStillOwned } from "../ingestion/chunkRepository.js";
import {
  abortMultipartUpload,
  completeMultipartUpload,
  createMultipartUpload,
  deleteS3Object,
  getPresignedDownloadUrl,
  getPresignedPartUrls,
  listUploadedParts,
  readS3ObjectHeader,
  stripEtagQuotes,
  type PresignedPartUrl,
} from "../../infrastructure/storage/s3StorageService.js";
import type { DocumentRecord } from "../../models/documentModel.js";
import { ApiError } from "../../utils/apiError.js";
import {
  abortUploadSessionAndDocument,
  claimUploadSessionForAbort,
  claimUploadSessionForCompletion,
  deleteOwnedDocumentAndChunks,
  failInvalidCompletedUpload,
  finalizeCompletedUpload,
  findOwnedDocumentById,
  findUploadSessionByDocumentId,
  listOwnedDocuments,
  markDocumentCancelled,
  markDocumentQueuedForRetry,
  markOutboxDispatched,
  markSessionInProgress,
  recordOutboxFailure,
  recordUploadedPartsAtomically,
  releaseReservedQuota,
  reserveStorageAndCreateSession,
  revertCompletionLockIfCompleting,
  setUploadSessionStatus,
} from "./documentRepository.js";
import type {
  CompleteUploadInput,
  InitiateUploadInput,
  InitiateUploadResponse,
  ListDocumentsQuery,
  PresignPartsInput,
  RecordPartsInput,
  UploadStatusResponse,
} from "./documentTypes.js";
import {
  ALLOWED_MIME_TO_FILE_TYPE,
  verifyFileSignature,
} from "./documentValidation.js";

const MIN_S3_PART_SIZE_BYTES = 5 * 1024 * 1024; // AWS S3 5 MB minimum for non-final parts
const UPLOAD_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function sanitizeFileName(fileName: string): string {
  const base = path.basename(fileName).trim();
  return base.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function assertUploadSessionActive(
  session: Awaited<ReturnType<typeof findUploadSessionByDocumentId>>
) {
  if (!session) {
    throw ApiError.notFound("Upload session not found for this document.");
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    throw ApiError.badRequest("Upload session has expired.");
  }

  if (session.status !== "initiated" && session.status !== "in_progress") {
    throw ApiError.badRequest(
      `Upload session is ${session.status} and cannot accept parts.`
    );
  }

  return session;
}

export async function initiateDocumentUpload(
  ownerId: string,
  input: InitiateUploadInput
): Promise<InitiateUploadResponse> {
  const config = getAppConfig();
  const fileType = ALLOWED_MIME_TO_FILE_TYPE[input.mimeType];
  if (!fileType) {
    throw ApiError.badRequest("Unsupported file type.");
  }

  const expectedExt = `.${fileType}`;
  if (!input.fileName.toLowerCase().endsWith(expectedExt)) {
    throw ApiError.badRequest(
      `File extension must match MIME type (${expectedExt}).`
    );
  }

  if (input.fileHeaderBase64) {
    const headerBuf = Buffer.from(input.fileHeaderBase64, "base64");
    const sig = verifyFileSignature(fileType, headerBuf);
    if (!sig.valid) {
      throw ApiError.badRequest(sig.reason || "Invalid file signature.");
    }
  }

  const chunkSizeBytes = config.MULTIPART_CHUNK_SIZE;
  const totalParts = Math.max(1, Math.ceil(input.sizeBytes / chunkSizeBytes));
  const documentId = new Types.ObjectId();
  const safeName = sanitizeFileName(input.fileName);
  const storageKey = `documents/${ownerId}/${documentId.toString()}/${safeName}`;
  const expiresAt = new Date(Date.now() + UPLOAD_SESSION_TTL_MS);

  const { uploadId, bucket } = await createMultipartUpload({
    key: storageKey,
    contentType: input.mimeType,
    metadata: {
      ownerId,
      documentId: documentId.toString(),
    },
  });

  try {
    const { document, uploadSession } = await reserveStorageAndCreateSession({
      documentId,
      ownerId,
      maxUserQuotaBytes: config.USER_STORAGE_QUOTA_BYTES,
      title: input.title || path.basename(input.fileName),
      originalName: input.fileName,
      fileType,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      checksumSha256: input.checksumSha256,
      storageBucket: bucket,
      storageKey,
      visibility: input.visibility ?? "private",
      tags: input.tags ?? [],
      uploadId,
      chunkSizeBytes,
      totalParts,
      expiresAt,
    });

    return {
      document: {
        id: document._id.toString(),
        title: document.title,
        originalName: document.originalName,
        fileType: document.fileType,
        sizeBytes: document.sizeBytes,
        status: document.status,
        storageKey: document.storageKey,
        createdAt: document.createdAt,
      },
      uploadSession: {
        id: uploadSession._id.toString(),
        uploadId: uploadSession.uploadId,
        chunkSizeBytes: uploadSession.chunkSizeBytes,
        totalParts: uploadSession.totalParts,
        expiresAt: uploadSession.expiresAt,
      },
    };
  } catch (error) {
    await abortMultipartUpload({ key: storageKey, uploadId }).catch(() => {});
    throw error;
  }
}

export async function presignDocumentParts(
  ownerId: string,
  documentId: string,
  input: PresignPartsInput
): Promise<{ uploadId: string; parts: PresignedPartUrl[] }> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  const session = assertUploadSessionActive(
    await findUploadSessionByDocumentId(documentId, ownerId)
  );

  const uniqueParts = Array.from(new Set(input.partNumbers)).sort(
    (a, b) => a - b
  );
  const outOfRange = uniqueParts.filter((num) => num > session.totalParts);
  if (outOfRange.length > 0) {
    throw ApiError.badRequest(
      `Part numbers exceed totalParts (${session.totalParts}): ${outOfRange.join(", ")}`
    );
  }

  const parts = await getPresignedPartUrls({
    key: session.storageKey,
    uploadId: session.uploadId,
    partNumbers: uniqueParts,
  });

  if (session.status === "initiated") {
    await markSessionInProgress(session._id);
  }

  return { uploadId: session.uploadId, parts };
}

export async function recordDocumentParts(
  ownerId: string,
  documentId: string,
  input: RecordPartsInput
): Promise<{
  recordedCount: number;
  uploadedBytes: number;
  totalSizeBytes: number;
  totalParts: number;
  uploadProgress: number;
}> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  const session = assertUploadSessionActive(
    await findUploadSessionByDocumentId(documentId, ownerId)
  );

  const invalidPart = input.parts.find(
    (p) => p.partNumber > session.totalParts
  );
  if (invalidPart) {
    throw ApiError.badRequest(
      `Part number ${invalidPart.partNumber} exceeds totalParts (${session.totalParts}).`
    );
  }

  const result = await recordUploadedPartsAtomically(session._id, input.parts);
  return {
    recordedCount: result.parts.length,
    uploadedBytes: result.uploadedBytes,
    totalSizeBytes: session.totalSizeBytes,
    totalParts: session.totalParts,
    uploadProgress: result.uploadProgress,
  };
}

export async function getDocumentUploadStatus(
  ownerId: string,
  documentId: string
): Promise<UploadStatusResponse> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  const session = await findUploadSessionByDocumentId(documentId, ownerId);
  if (!session) {
    throw ApiError.notFound("Upload session not found for this document.");
  }

  // Prefer authoritative S3 part state while upload is active
  let authoritativeParts = session.parts.map((p) => ({
    partNumber: p.partNumber,
    etag: p.etag,
    sizeBytes: p.sizeBytes,
  }));

  if (session.status === "initiated" || session.status === "in_progress") {
    try {
      const s3Parts = await listUploadedParts({
        key: session.storageKey,
        uploadId: session.uploadId,
      });
      authoritativeParts = s3Parts;
    } catch {
      // Fall back to DB snapshot if S3 is temporarily unreachable
    }
  }

  const uploadedBytes = authoritativeParts.reduce(
    (sum, p) => sum + p.sizeBytes,
    0
  );
  const uploadedSet = new Set(authoritativeParts.map((p) => p.partNumber));
  const missingPartNumbers: number[] = [];
  for (let i = 1; i <= session.totalParts; i += 1) {
    if (!uploadedSet.has(i)) {
      missingPartNumbers.push(i);
    }
  }

  return {
    documentId: document._id.toString(),
    uploadId: session.uploadId,
    status: session.status,
    totalSizeBytes: session.totalSizeBytes,
    uploadedBytes,
    chunkSizeBytes: session.chunkSizeBytes,
    totalParts: session.totalParts,
    uploadedParts: authoritativeParts,
    missingPartNumbers,
    expiresAt: session.expiresAt,
  };
}

export async function completeDocumentUpload(
  ownerId: string,
  documentId: string,
  input: CompleteUploadInput
): Promise<DocumentRecord> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  const existingSession = await findUploadSessionByDocumentId(
    documentId,
    ownerId
  );
  if (!existingSession) {
    throw ApiError.notFound("Upload session not found for this document.");
  }
  if (existingSession.status === "completed") {
    throw ApiError.conflict("Upload has already been completed.");
  }
  if (
    existingSession.status !== "initiated" &&
    existingSession.status !== "in_progress"
  ) {
    throw ApiError.badRequest(
      `Cannot complete upload in status: ${existingSession.status}.`
    );
  }
  if (existingSession.expiresAt.getTime() <= Date.now()) {
    await abortMultipartUpload({
      key: existingSession.storageKey,
      uploadId: existingSession.uploadId,
    }).catch(() => {});
    await abortUploadSessionAndDocument({
      sessionId: existingSession._id,
      documentId: document._id,
      ownerId,
      sizeBytes: document.sizeBytes,
      status: "expired",
    });
    throw ApiError.badRequest("Upload session has expired.");
  }

  // Atomic lock prevents concurrent completion races
  const lockedSession = await claimUploadSessionForCompletion(
    documentId,
    ownerId
  );
  if (!lockedSession) {
    throw ApiError.conflict(
      "Upload completion or abort is already in progress."
    );
  }

  try {
    // Authoritatively verify actual uploaded parts directly from S3
    const s3Parts = await listUploadedParts({
      key: lockedSession.storageKey,
      uploadId: lockedSession.uploadId,
    });

    const s3PartMap = new Map(s3Parts.map((p) => [p.partNumber, p]));
    const unexpectedParts = s3Parts
      .filter((p) => p.partNumber < 1 || p.partNumber > lockedSession.totalParts)
      .map((p) => p.partNumber);

    if (unexpectedParts.length > 0) {
      throw ApiError.badRequest("Unexpected extra parts found in S3 upload.", {
        unexpectedParts,
      });
    }

    const missingParts: number[] = [];
    for (let i = 1; i <= lockedSession.totalParts; i += 1) {
      if (!s3PartMap.has(i)) {
        missingParts.push(i);
      }
    }

    if (missingParts.length > 0) {
      throw ApiError.badRequest(
        "Cannot complete upload; S3 is missing uploaded parts.",
        { missingPartNumbers: missingParts }
      );
    }

    // Validate minimum 5 MB for every non-final part and exact total byte size
    for (const part of s3Parts) {
      if (
        part.partNumber < lockedSession.totalParts &&
        part.sizeBytes < MIN_S3_PART_SIZE_BYTES
      ) {
        throw ApiError.badRequest(
          `Part ${part.partNumber} is ${part.sizeBytes} bytes, below S3 minimum ${MIN_S3_PART_SIZE_BYTES} bytes.`
        );
      }
    }

    const actualTotalBytes = s3Parts.reduce((sum, p) => sum + p.sizeBytes, 0);
    if (actualTotalBytes !== lockedSession.totalSizeBytes) {
      throw ApiError.badRequest(
        `Uploaded S3 size (${actualTotalBytes} bytes) does not match declared file size (${lockedSession.totalSizeBytes} bytes).`
      );
    }

    // If client submitted parts, cross-verify their ETags against authoritative S3 ETags
    if (input.parts && input.parts.length > 0) {
      for (const clientPart of input.parts) {
        const s3Part = s3PartMap.get(clientPart.partNumber);
        if (
          !s3Part ||
          stripEtagQuotes(clientPart.etag) !== stripEtagQuotes(s3Part.etag)
        ) {
          throw ApiError.badRequest(
            `Part ${clientPart.partNumber} ETag mismatch against S3.`
          );
        }
      }
    }

    await completeMultipartUpload({
      key: lockedSession.storageKey,
      uploadId: lockedSession.uploadId,
      parts: s3Parts.map((p) => ({
        partNumber: p.partNumber,
        etag: p.etag,
      })),
    });

    // Verify assembled object magic-byte signature before indexing
    const headerBytes = await readS3ObjectHeader(lockedSession.storageKey, 64);
    const sigCheck = verifyFileSignature(document.fileType, headerBytes);
    if (!sigCheck.valid) {
      await deleteS3Object(lockedSession.storageKey).catch(() => {});
      await failInvalidCompletedUpload({
        sessionId: lockedSession._id,
        documentId: document._id,
        ownerId,
        sizeBytes: document.sizeBytes,
        reason: sigCheck.reason || "Invalid file signature.",
      });
      throw ApiError.badRequest(
        sigCheck.reason || "Uploaded file failed signature validation."
      );
    }

    const now = new Date();
    const authoritativeParts = s3Parts.map((p) => ({
      partNumber: p.partNumber,
      etag: p.etag,
      sizeBytes: p.sizeBytes,
      uploadedAt: now,
    }));

    const { document: updatedDoc, outboxId } = await finalizeCompletedUpload({
      sessionId: lockedSession._id,
      documentId: document._id,
      ownerId,
      sizeBytes: document.sizeBytes,
      parts: authoritativeParts,
    });

    // Dispatch BullMQ job; if enqueue fails, OutboxRelay reconciles automatically
    try {
      const jobId = await enqueueDocumentIngestion({
        documentId: updatedDoc._id.toString(),
        ownerId,
      });
      await markOutboxDispatched(outboxId, updatedDoc._id, jobId);
      if (jobId) {
        updatedDoc.jobId = jobId;
      }
    } catch (queueError) {
      const msg =
        queueError instanceof Error
          ? queueError.message
          : "Queue enqueue failed";
      await recordOutboxFailure(outboxId, msg).catch(() => {});
      console.warn(
        `[Documents] Immediate BullMQ enqueue failed for doc ${updatedDoc._id.toString()}; queued in outbox for relay:`,
        msg
      );
    }

    return updatedDoc;
  } catch (error) {
    // Only revert to in_progress if still holding the completion lock
    await revertCompletionLockIfCompleting(lockedSession._id).catch(() => {});
    throw error;
  }
}

export async function abortDocumentUpload(
  ownerId: string,
  documentId: string
): Promise<void> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  const session = await findUploadSessionByDocumentId(documentId, ownerId);
  if (!session) {
    throw ApiError.notFound("Upload session not found for this document.");
  }

  if (session.status === "completed") {
    throw ApiError.badRequest(
      "Cannot abort a completed upload; delete the document instead."
    );
  }
  if (session.status === "aborted" || session.status === "expired") {
    return;
  }

  const locked = await claimUploadSessionForAbort(documentId, ownerId);
  if (!locked) {
    throw ApiError.conflict("Upload is currently completing or aborting.");
  }

  try {
    await abortMultipartUpload({
      key: locked.storageKey,
      uploadId: locked.uploadId,
    });

    await abortUploadSessionAndDocument({
      sessionId: locked._id,
      documentId: document._id,
      ownerId,
      sizeBytes: document.sizeBytes,
    });
  } catch (error) {
    await setUploadSessionStatus(locked._id, "in_progress").catch(() => {});
    throw error;
  }
}

export async function getUserDocuments(
  ownerId: string,
  query: ListDocumentsQuery
) {
  const { items, total } = await listOwnedDocuments(ownerId, query);
  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getDocumentById(ownerId: string, documentId: string) {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  const canDownload =
    document.status !== "pending" &&
    document.status !== "uploading" &&
    document.status !== "failed";

  const downloadUrl = canDownload
    ? await getPresignedDownloadUrl(document.storageKey)
    : undefined;

  return {
    document,
    ...(downloadUrl ? { downloadUrl } : {}),
  };
}

export async function deleteUserDocument(
  ownerId: string,
  documentId: string
): Promise<void> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  const session = await findUploadSessionByDocumentId(documentId, ownerId);

  cancelActiveWorkerJob(document.jobId, "Document deleted");
  await cancelDocumentIngestionJob(document.jobId).catch(() => {});

  // Perform S3 cleanup first; deleteS3Object & abortMultipartUpload safely ignore 404
  if (
    session &&
    (session.status === "initiated" || session.status === "in_progress")
  ) {
    await abortMultipartUpload({
      key: session.storageKey,
      uploadId: session.uploadId,
    });
  } else {
    await deleteS3Object(document.storageKey);
  }

  await deleteOwnedDocumentAndChunks({
    document,
    ownerId,
    sessionId: session?._id,
  });
}

export async function retryDocumentProcessing(
  ownerId: string,
  documentId: string
): Promise<DocumentRecord> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  if (document.status === "uploading" || document.status === "pending") {
    throw ApiError.badRequest("Upload is not complete yet.");
  }

  const activeStatuses = new Set([
    "queued",
    "extracting",
    "chunking",
    "embedding",
  ]);
  if (activeStatuses.has(document.status)) {
    const existingJobState = await getIngestionJobState(document.jobId).catch(
      () => null
    );
    if (
      existingJobState === "active" ||
      existingJobState === "waiting" ||
      existingJobState === "delayed" ||
      existingJobState === "waiting-children" ||
      existingJobState === "prioritized"
    ) {
      throw ApiError.conflict("Document ingestion is already in progress.");
    }
  }

  // Cancel any prior local execution or pending Redis job before scheduling a new job
  cancelActiveWorkerJob(document.jobId, "Superseded by retry");
  await cancelDocumentIngestionJob(document.jobId).catch(() => {});

  const nextJobId = createDocumentJobId(document._id.toString());
  const updated = await markDocumentQueuedForRetry(
    document._id,
    ownerId,
    nextJobId
  );

  if (!updated) {
    throw ApiError.notFound("Document not found.");
  }

  try {
    await enqueueDocumentIngestion(
      {
        documentId: document._id.toString(),
        ownerId,
      },
      nextJobId
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message.slice(0, 480) : "Queue enqueue failed";
    await markDocumentFailedIfStillOwned({
      documentId: document._id.toString(),
      jobId: nextJobId,
      errorMessage: `Failed to enqueue document retry: ${message}`.slice(0, 480),
    }).catch(() => {});
    throw new ApiError(503, `Failed to enqueue document retry: ${message}`);
  }

  return updated;
}

export async function cancelDocumentProcessing(
  ownerId: string,
  documentId: string
): Promise<DocumentRecord> {
  const document = await findOwnedDocumentById(documentId, ownerId);
  if (!document) {
    throw ApiError.notFound("Document not found.");
  }

  cancelActiveWorkerJob(document.jobId, "Cancelled by user");
  await cancelDocumentIngestionJob(document.jobId);
  const updated = await markDocumentCancelled(document._id, ownerId);
  if (!updated) {
    throw ApiError.notFound("Document not found.");
  }

  return updated;
}

export { releaseReservedQuota };
