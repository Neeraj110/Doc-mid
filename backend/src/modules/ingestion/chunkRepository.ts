import { Types } from "mongoose";
import { EMBEDDING_DIMENSIONS } from "../../config/vectorDb.js";
import { DocumentChunkModel } from "../../models/documentChunkModel.js";
import {
  DocumentModel,
  type DocumentProcessingStatus,
  type DocumentRecord,
  type DocumentVisibility,
  type SupportedFileType,
} from "../../models/documentModel.js";
import { UsageLogModel } from "../../models/usageLogModel.js";
import type { IngestionChunk } from "./textChunker.js";

export type ClaimIngestionResult =
  | { status: "claimed"; document: DocumentRecord }
  | { status: "not_found" }
  | { status: "already_indexed" }
  | { status: "superseded" }
  | { status: "locked_by_other" };

export async function claimDocumentForIngestion(params: {
  documentId: string;
  ownerId: string;
  runId: string;
  expectedJobId?: string;
  leaseMs: number;
}): Promise<ClaimIngestionResult> {
  const docObjectId = new Types.ObjectId(params.documentId);
  const ownerObjectId = new Types.ObjectId(params.ownerId);
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + params.leaseMs);

  const filter: Record<string, unknown> = {
    _id: docObjectId,
    ownerId: ownerObjectId,
    isDeleted: false,
    status: { $ne: "indexed" },
    $and: [
      {
        $or: [
          { activeIngestionRunId: { $exists: false } },
          { activeIngestionRunId: null },
          { ingestionLeaseExpiresAt: { $lte: now } },
        ],
      },
      ...(params.expectedJobId
        ? [
            {
              $or: [
                { jobId: params.expectedJobId },
                { jobId: { $exists: false } },
                { jobId: null },
              ],
            },
          ]
        : []),
    ],
  };

  const claimed = await DocumentModel.findOneAndUpdate(
    filter,
    {
      $set: {
        activeIngestionRunId: params.runId,
        ingestionLeaseExpiresAt: leaseExpiresAt,
        status: "extracting" satisfies DocumentProcessingStatus,
        processingProgress: 15,
        ...(params.expectedJobId ? { jobId: params.expectedJobId } : {}),
      },
      $unset: { errorMessage: "" },
    },
    { returnDocument: "after" }
  );

  if (claimed) {
    return { status: "claimed", document: claimed };
  }

  const existing = await DocumentModel.findOne({
    _id: docObjectId,
    ownerId: ownerObjectId,
    isDeleted: false,
  });

  if (!existing) {
    return { status: "not_found" };
  }
  if (existing.status === "indexed") {
    return { status: "already_indexed" };
  }
  if (
    params.expectedJobId &&
    existing.jobId &&
    existing.jobId !== params.expectedJobId
  ) {
    return { status: "superseded" };
  }

  return { status: "locked_by_other" };
}

export async function renewIngestionLease(
  documentId: Types.ObjectId,
  runId: string,
  leaseMs: number
): Promise<boolean> {
  const res = await DocumentModel.updateOne(
    { _id: documentId, activeIngestionRunId: runId, isDeleted: false },
    { $set: { ingestionLeaseExpiresAt: new Date(Date.now() + leaseMs) } }
  );
  return res.matchedCount > 0;
}

export async function releaseIngestionLease(
  documentId: Types.ObjectId,
  runId: string
): Promise<void> {
  await DocumentModel.updateOne(
    { _id: documentId, activeIngestionRunId: runId },
    { $unset: { activeIngestionRunId: "", ingestionLeaseExpiresAt: "" } }
  );
}

export async function updateDocumentIngestionStage(
  documentId: Types.ObjectId,
  runId: string,
  status: DocumentProcessingStatus,
  processingProgress: number,
  leaseMs?: number
): Promise<boolean> {
  const setFields: Record<string, unknown> = {
    status,
    processingProgress,
  };
  if (leaseMs !== undefined) {
    setFields.ingestionLeaseExpiresAt = new Date(Date.now() + leaseMs);
  }

  const updateOp: Record<string, unknown> = { $set: setFields };
  if (status === "extracting") {
    updateOp.$unset = { errorMessage: "" };
  }

  const res = await DocumentModel.updateOne(
    { _id: documentId, activeIngestionRunId: runId, isDeleted: false },
    updateOp
  );
  return res.matchedCount > 0;
}

export async function resetDocumentForRetryAttempt(
  documentId: Types.ObjectId,
  runId: string
): Promise<void> {
  await DocumentModel.updateOne(
    { _id: documentId, activeIngestionRunId: runId, isDeleted: false },
    {
      $set: {
        status: "queued" satisfies DocumentProcessingStatus,
        processingProgress: 0,
      },
      $unset: {
        errorMessage: "",
        activeIngestionRunId: "",
        ingestionLeaseExpiresAt: "",
      },
    }
  );
}

export async function clearDocumentChunks(
  documentId: Types.ObjectId
): Promise<void> {
  await DocumentChunkModel.deleteMany({ documentId });
}

export async function clearDocumentChunksIfRunOwned(
  documentId: Types.ObjectId,
  runId: string
): Promise<boolean> {
  const owned = await DocumentModel.exists({
    _id: documentId,
    activeIngestionRunId: runId,
  });
  if (!owned) {
    return false;
  }
  await DocumentChunkModel.deleteMany({ documentId });
  return true;
}

export async function insertEmbeddedChunks(params: {
  documentId: Types.ObjectId;
  ownerId: Types.ObjectId;
  allowedUserIds: Types.ObjectId[];
  visibility: DocumentVisibility;
  sourceFileName: string;
  fileType: SupportedFileType;
  embeddingModel: string;
  chunks: IngestionChunk[];
  vectors: number[][];
}): Promise<void> {
  const now = new Date();
  const docs = params.chunks.map((chunk, idx) => {
    const metadata: Record<string, unknown> = {
      sourceFileName: params.sourceFileName,
      fileType: params.fileType,
    };
    if (chunk.pageNumber !== undefined) metadata.pageNumber = chunk.pageNumber;
    if (chunk.sectionTitle !== undefined) metadata.sectionTitle = chunk.sectionTitle;
    if (chunk.startChar !== undefined) metadata.startChar = chunk.startChar;
    if (chunk.endChar !== undefined) metadata.endChar = chunk.endChar;
    if (chunk.rowStart !== undefined) metadata.rowStart = chunk.rowStart;
    if (chunk.rowEnd !== undefined) metadata.rowEnd = chunk.rowEnd;

    return {
      documentId: params.documentId,
      ownerId: params.ownerId,
      allowedUserIds: params.allowedUserIds,
      visibility: params.visibility,
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      tokenCount: chunk.tokenCount,
      contentHash: chunk.contentHash,
      embedding: params.vectors[idx],
      embeddingModel: params.embeddingModel,
      metadata,
      createdAt: now,
      updatedAt: now,
    };
  });

  // Insert directly via the native MongoDB driver with ordered: false to avoid
  // millions of per-float Mongoose schema casts on 3072-dim embedding vectors.
  await DocumentChunkModel.collection.insertMany(docs, { ordered: false });
}

export async function markDocumentIndexed(params: {
  documentId: Types.ObjectId;
  ownerId: Types.ObjectId;
  runId: string;
  pageCount?: number;
  wordCount: number;
  chunkCount: number;
  embeddingModel: string;
  totalTokens: number;
  totalCostUsd: number;
  latencyMs: number;
}): Promise<boolean> {
  const updated = await DocumentModel.updateOne(
    {
      _id: params.documentId,
      activeIngestionRunId: params.runId,
      isDeleted: false,
    },
    {
      $set: {
        status: "indexed" satisfies DocumentProcessingStatus,
        processingProgress: 100,
        pageCount: params.pageCount,
        wordCount: params.wordCount,
        chunkCount: params.chunkCount,
        embeddingModel: params.embeddingModel,
        embeddingDimensions: EMBEDDING_DIMENSIONS,
        processedAt: new Date(),
      },
      $unset: {
        errorMessage: "",
        activeIngestionRunId: "",
        ingestionLeaseExpiresAt: "",
      },
    }
  );

  if (updated.matchedCount === 0) {
    return false;
  }

  await UsageLogModel.create([
    {
      userId: params.ownerId,
      documentId: params.documentId,
      action: "embedding",
      model: params.embeddingModel,
      promptTokens: params.totalTokens,
      completionTokens: 0,
      totalTokens: params.totalTokens,
      estimatedCostUsd: params.totalCostUsd,
      latencyMs: params.latencyMs,
      status: "success",
    },
    {
      userId: params.ownerId,
      documentId: params.documentId,
      action: "document_processing",
      model: params.embeddingModel,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: params.latencyMs,
      status: "success",
    },
  ]);

  return true;
}

export async function markDocumentIngestionFailed(params: {
  documentId: Types.ObjectId;
  ownerId: Types.ObjectId;
  runId: string;
  embeddingModel: string;
  latencyMs: number;
  errorMessage: string;
}): Promise<boolean> {
  const updated = await DocumentModel.updateOne(
    {
      _id: params.documentId,
      activeIngestionRunId: params.runId,
      isDeleted: false,
    },
    {
      $set: { status: "failed", errorMessage: params.errorMessage },
      $unset: { activeIngestionRunId: "", ingestionLeaseExpiresAt: "" },
    }
  );

  if (updated.matchedCount === 0) {
    return false;
  }

  await UsageLogModel.create({
    userId: params.ownerId,
    documentId: params.documentId,
    action: "document_processing",
    model: params.embeddingModel,
    estimatedCostUsd: 0,
    latencyMs: params.latencyMs,
    status: "failed",
    errorMessage: params.errorMessage,
  });

  return true;
}

export async function markDocumentFailedIfStillOwned(params: {
  documentId: string;
  jobId?: string;
  errorMessage: string;
}): Promise<void> {
  const filter: Record<string, unknown> = {
    _id: new Types.ObjectId(params.documentId),
    isDeleted: false,
    status: { $nin: ["indexed", "failed"] },
  };
  if (params.jobId) {
    filter.$or = [
      { jobId: params.jobId },
      { jobId: { $exists: false } },
      { jobId: null },
    ];
  }

  await DocumentModel.updateOne(filter, {
    $set: {
      status: "failed" satisfies DocumentProcessingStatus,
      errorMessage: params.errorMessage,
    },
    $unset: {
      activeIngestionRunId: "",
      ingestionLeaseExpiresAt: "",
    },
  });
}
