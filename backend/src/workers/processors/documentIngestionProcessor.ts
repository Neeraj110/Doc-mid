import type { Job } from "bullmq";
import type { DocumentIngestionJobData } from "../../infrastructure/queue/queueTypes.js";
import { processDocumentIngestion } from "../../modules/ingestion/ingestionService.js";

/**
 * BullMQ job processor entry point for document ingestion.
 * Declaring 3 parameters (`job`, `_token`, `signal`) enables BullMQ's AbortSignal support.
 */
export async function documentIngestionProcessor(
  job: Job<DocumentIngestionJobData>,
  _token?: string,
  signal?: AbortSignal
): Promise<void> {
  const maxAttempts = job.opts.attempts ?? 1;
  const attemptNumber = job.attemptsMade + 1;

  await processDocumentIngestion({
    documentId: job.data.documentId,
    ownerId: job.data.ownerId,
    jobId: job.id,
    attemptNumber,
    maxAttempts,
    signal,
    onProgress: async (percent) => {
      if (!signal?.aborted) {
        await job.updateProgress(percent).catch(() => {});
      }
    },
  });
}
