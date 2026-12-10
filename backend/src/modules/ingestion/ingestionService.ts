import crypto from "node:crypto";
import fs from "node:fs/promises";
import { UnrecoverableError } from "bullmq";
import { Types } from "mongoose";
import { getAppConfig } from "../../config/env.js";
import { downloadS3ObjectToTempFile } from "../../infrastructure/storage/s3StorageService.js";
import {
  claimDocumentForIngestion,
  clearDocumentChunksIfRunOwned,
  insertEmbeddedChunks,
  markDocumentIndexed,
  markDocumentIngestionFailed,
  releaseIngestionLease,
  renewIngestionLease,
  resetDocumentForRetryAttempt,
  updateDocumentIngestionStage,
} from "./chunkRepository.js";
import {
  embedChunkTexts,
  getGeminiEmbeddingModelName,
} from "./embeddingService.js";
import {
  createDocumentTextSplitter,
  splitSegmentIntoChunks,
  type IngestionChunk,
} from "./textChunker.js";
import {
  streamExtractedSegmentsFromFile,
  yieldToEventLoop,
  type StreamedExtractionStats,
} from "./textExtractor.js";

const INGESTION_LEASE_MS = 120_000;
const LEASE_HEARTBEAT_INTERVAL_MS = 30_000;
const MIN_PIPELINE_EMBED_BATCH_SIZE = 100;

class SupersededIngestionError extends Error {
  constructor(message = "Ingestion run was superseded by a newer execution.") {
    super(message);
    this.name = "SupersededIngestionError";
  }
}

interface ActiveInProcessRun {
  runId: string;
  abortController: AbortController;
  done: Promise<void>;
}

const activeInProcessRuns = new Map<string, ActiveInProcessRun>();

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const reason = signal.reason;
    if (reason instanceof Error) throw reason;
    const err = new Error(
      typeof reason === "string" && reason.length > 0
        ? reason
        : "Document ingestion aborted"
    );
    err.name = "AbortError";
    throw err;
  }
}

function isDeterministicIngestionError(message: string): boolean {
  return (
    message.includes("exceeds parser limit") ||
    message.includes("No readable text chunks found") ||
    message.includes("exceeded ingestion size limit")
  );
}

export async function processDocumentIngestion(params: {
  documentId: string;
  ownerId: string;
  jobId?: string;
  attemptNumber?: number;
  maxAttempts?: number;
  signal?: AbortSignal;
  onProgress?: (percent: number) => Promise<void>;
}): Promise<void> {
  // Ensure only one in-process execution runs per document at any moment
  while (true) {
    throwIfAborted(params.signal);
    const existing = activeInProcessRuns.get(params.documentId);
    if (!existing) break;
    existing.abortController.abort(new SupersededIngestionError());
    await existing.done.catch(() => {});
  }

  throwIfAborted(params.signal);

  const runId = crypto.randomUUID();
  const runAbortController = new AbortController();
  const runSignal = runAbortController.signal;

  const onExternalAbort = () => {
    runAbortController.abort(params.signal?.reason);
  };
  if (params.signal) {
    if (params.signal.aborted) {
      onExternalAbort();
    } else {
      params.signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let resolveDone!: () => void;
  const donePromise = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  activeInProcessRuns.set(params.documentId, {
    runId,
    abortController: runAbortController,
    done: donePromise,
  });

  const startedAt = performance.now();
  const { EMBEDDING_BATCH_SIZE, EMBEDDING_CONCURRENCY, MAX_INGESTION_FILE_BYTES } =
    getAppConfig();
  const pipelineBatchSize = Math.min(
    250,
    Math.max(EMBEDDING_BATCH_SIZE, MIN_PIPELINE_EMBED_BATCH_SIZE)
  );
  let tempFilePath: string | null = null;
  let docObjectId: Types.ObjectId | null = null;
  let ownerObjectId: Types.ObjectId | null = null;
  let claimedLease = false;
  let leaseHeartbeat: ReturnType<typeof setInterval> | null = null;
  const inFlightBatches = new Set<Promise<void>>();

  try {
    const claimResult = await claimDocumentForIngestion({
      documentId: params.documentId,
      ownerId: params.ownerId,
      runId,
      expectedJobId: params.jobId,
      leaseMs: INGESTION_LEASE_MS,
    });

    if (
      claimResult.status === "not_found" ||
      claimResult.status === "already_indexed" ||
      claimResult.status === "superseded"
    ) {
      return;
    }

    if (claimResult.status === "locked_by_other") {
      throw new Error(
        `Document ${params.documentId} ingestion is currently locked by another active worker.`
      );
    }

    claimedLease = true;
    const document = claimResult.document;
    docObjectId = document._id;
    ownerObjectId = document.ownerId;
    const activeDocId = docObjectId;
    const activeOwnerId = ownerObjectId;

    // Renew MongoDB lease on a background timer instead of blocking every batch
    leaseHeartbeat = setInterval(() => {
      if (runSignal.aborted) return;
      void renewIngestionLease(activeDocId, runId, INGESTION_LEASE_MS)
        .then((stillOwned) => {
          if (!stillOwned && !runSignal.aborted) {
            runAbortController.abort(new SupersededIngestionError());
          }
        })
        .catch(() => {});
    }, LEASE_HEARTBEAT_INTERVAL_MS);

    const allowedUserIds = Array.from(
      new Set([
        params.ownerId,
        ...document.sharedWith.map((perm) => perm.userId.toString()),
      ])
    ).map((id) => new Types.ObjectId(id));

    await params.onProgress?.(15);

    // 1. Stream S3 object to bounded temp file on disk
    const downloaded = await downloadS3ObjectToTempFile(
      document.storageKey,
      MAX_INGESTION_FILE_BYTES
    );
    tempFilePath = downloaded.filePath;
    throwIfAborted(runSignal);

    // 2. Clear any stale chunks from prior incomplete attempts under active lease ownership
    const cleared = await clearDocumentChunksIfRunOwned(activeDocId, runId);
    if (!cleared) {
      throw new SupersededIngestionError();
    }

    // 3. Pipelined extraction -> chunking -> concurrent Gemini embeddings -> unordered MongoDB bulk inserts
    const splitter = createDocumentTextSplitter();
    const extractionStats: StreamedExtractionStats = {
      wordCount: 0,
      segmentCount: 0,
    };

    let globalOffset = 0;
    let totalChunks = 0;
    let totalTokens = 0;
    let totalCostUsd = 0;
    let embeddingModel = getGeminiEmbeddingModelName();
    let pendingChunks: IngestionChunk[] = [];
    let transitionedToChunking = false;
    let transitionedToEmbedding = false;
    let lastReportedProgress = 15;
    let lastSegmentPage = 0;
    let maxCompletedPage = 0;
    let segmentCounter = 0;
    let pipelineError: unknown = null;

    const scheduleBatch = async (
      batch: IngestionChunk[],
      batchMaxPage: number
    ): Promise<void> => {
      if (batch.length === 0) return;
      if (pipelineError) throw pipelineError;

      while (inFlightBatches.size >= EMBEDDING_CONCURRENCY) {
        await Promise.race(inFlightBatches);
        if (pipelineError) throw pipelineError;
      }

      throwIfAborted(runSignal);

      if (!transitionedToEmbedding) {
        transitionedToEmbedding = true;
        lastReportedProgress = 65;
        const updated = await updateDocumentIngestionStage(
          activeDocId,
          runId,
          "embedding",
          65,
          INGESTION_LEASE_MS
        );
        if (!updated) throw new SupersededIngestionError();
        await params.onProgress?.(65);
      }

      const task = (async () => {
        throwIfAborted(runSignal);

        const embedded = await embedChunkTexts(
          batch.map((c) => c.content),
          runSignal
        );
        embeddingModel = embedded.model;
        totalTokens += embedded.estimatedTokens;
        totalCostUsd += embedded.estimatedCostUsd;

        throwIfAborted(runSignal);

        await insertEmbeddedChunks({
          documentId: activeDocId,
          ownerId: activeOwnerId,
          allowedUserIds,
          visibility: document.visibility,
          sourceFileName: document.originalName,
          fileType: document.fileType,
          embeddingModel: embedded.model,
          chunks: batch,
          vectors: embedded.vectors,
        });

        if (batchMaxPage > maxCompletedPage) {
          maxCompletedPage = batchMaxPage;
        }
        if (
          extractionStats.pageCount &&
          extractionStats.pageCount > 0 &&
          maxCompletedPage > 0
        ) {
          const nextProgress = Math.min(
            95,
            65 + Math.round((maxCompletedPage / extractionStats.pageCount) * 30)
          );
          if (nextProgress >= lastReportedProgress + 5) {
            lastReportedProgress = nextProgress;
            const updated = await updateDocumentIngestionStage(
              activeDocId,
              runId,
              "embedding",
              nextProgress,
              INGESTION_LEASE_MS
            );
            if (!updated) throw new SupersededIngestionError();
            await params.onProgress?.(nextProgress);
          }
        }
      })()
        .catch((err) => {
          if (!pipelineError) {
            pipelineError = err;
          }
          runAbortController.abort(err);
        })
        .finally(() => {
          inFlightBatches.delete(task);
        });

      inFlightBatches.add(task);
    };

    for await (const segment of streamExtractedSegmentsFromFile({
      filePath: tempFilePath,
      fileType: document.fileType,
      fileSizeBytes: downloaded.byteCount,
      stats: extractionStats,
      signal: runSignal,
    })) {
      if (pipelineError) throw pipelineError;
      throwIfAborted(runSignal);

      segmentCounter += 1;
      if (segment.pageNumber) {
        lastSegmentPage = segment.pageNumber;
      }

      if (!transitionedToChunking) {
        transitionedToChunking = true;
        lastReportedProgress = 40;
        const updated = await updateDocumentIngestionStage(
          activeDocId,
          runId,
          "chunking",
          40,
          INGESTION_LEASE_MS
        );
        if (!updated) throw new SupersededIngestionError();
        await params.onProgress?.(40);
      }

      const { chunks, nextGlobalOffset } = await splitSegmentIntoChunks({
        splitter,
        segment,
        startingChunkIndex: totalChunks,
        globalCharOffset: globalOffset,
      });
      globalOffset = nextGlobalOffset;
      totalChunks += chunks.length;
      pendingChunks.push(...chunks);

      while (pendingChunks.length >= pipelineBatchSize) {
        const batch = pendingChunks.splice(0, pipelineBatchSize);
        await scheduleBatch(batch, lastSegmentPage);
      }

      if (segmentCounter % 16 === 0) {
        await yieldToEventLoop();
      }
    }

    if (pendingChunks.length > 0 && !pipelineError) {
      const remaining = pendingChunks;
      pendingChunks = [];
      await scheduleBatch(remaining, lastSegmentPage);
    }

    if (inFlightBatches.size > 0) {
      await Promise.all(inFlightBatches);
    }
    if (pipelineError) {
      throw pipelineError;
    }
    throwIfAborted(runSignal);

    if (extractionStats.segmentCount === 0 || totalChunks === 0) {
      throw new Error("No readable text chunks found in document.");
    }

    // 4. Finalize document as indexed atomically under run ownership
    const markedIndexed = await markDocumentIndexed({
      documentId: activeDocId,
      ownerId: activeOwnerId,
      runId,
      pageCount: extractionStats.pageCount,
      wordCount: extractionStats.wordCount,
      chunkCount: totalChunks,
      embeddingModel,
      totalTokens,
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      latencyMs: Math.round(performance.now() - startedAt),
    });

    if (!markedIndexed) {
      throw new SupersededIngestionError();
    }

    await params.onProgress?.(100);
  } catch (error) {
    if (inFlightBatches.size > 0) {
      await Promise.allSettled(inFlightBatches);
    }

    if (
      error instanceof SupersededIngestionError ||
      runSignal.reason instanceof SupersededIngestionError
    ) {
      return;
    }

    if (runSignal.aborted) {
      if (docObjectId && claimedLease) {
        await clearDocumentChunksIfRunOwned(docObjectId, runId).catch(() => {});
        await releaseIngestionLease(docObjectId, runId).catch(() => {});
      }
      throw error;
    }

    const message =
      error instanceof Error
        ? error.message.slice(0, 480)
        : "Document ingestion failed";

    if (docObjectId && ownerObjectId && claimedLease) {
      await clearDocumentChunksIfRunOwned(docObjectId, runId).catch(() => {});

      const deterministic = isDeterministicIngestionError(message);
      const isFinalAttempt =
        deterministic ||
        (params.attemptNumber ?? 1) >= (params.maxAttempts ?? 1);

      if (isFinalAttempt) {
        await markDocumentIngestionFailed({
          documentId: docObjectId,
          ownerId: ownerObjectId,
          runId,
          embeddingModel: getGeminiEmbeddingModelName(),
          latencyMs: Math.round(performance.now() - startedAt),
          errorMessage: message,
        }).catch(() => {});

        if (deterministic) {
          throw new UnrecoverableError(message);
        }
      } else {
        await resetDocumentForRetryAttempt(docObjectId, runId).catch(() => {});
      }
    }

    throw error;
  } finally {
    if (leaseHeartbeat) {
      clearInterval(leaseHeartbeat);
      leaseHeartbeat = null;
    }
    if (params.signal) {
      params.signal.removeEventListener("abort", onExternalAbort);
    }
    if (docObjectId && claimedLease) {
      await releaseIngestionLease(docObjectId, runId).catch(() => {});
    }
    if (tempFilePath) {
      await fs.unlink(tempFilePath).catch(() => {});
    }
    const current = activeInProcessRuns.get(params.documentId);
    if (current?.runId === runId) {
      activeInProcessRuns.delete(params.documentId);
    }
    resolveDone();
  }
}
