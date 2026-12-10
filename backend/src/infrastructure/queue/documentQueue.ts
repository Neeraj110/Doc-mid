import { Queue, type Job } from "bullmq";
import { getAppConfig } from "../../config/env.js";
import {
  DOCUMENT_INGESTION_QUEUE,
  type BullMQJobState,
  type BullMQJobSummary,
  type DocumentIngestionJobData,
} from "./queueTypes.js";
import { getBullMQRedisConnection } from "./redisConnection.js";

let queueInstance: Queue<DocumentIngestionJobData> | null = null;

export function getDocumentIngestionQueue(): Queue<DocumentIngestionJobData> {
  if (queueInstance) {
    return queueInstance;
  }

  const { MAX_PROCESSING_ATTEMPTS } = getAppConfig();

  queueInstance = new Queue<DocumentIngestionJobData>(DOCUMENT_INGESTION_QUEUE, {
    connection: getBullMQRedisConnection(),
    defaultJobOptions: {
      attempts: MAX_PROCESSING_ATTEMPTS,
      backoff: {
        type: "exponential",
        delay: 3000,
      },
      removeOnComplete: { count: 200 },
      removeOnFail: false,
    },
  });

  queueInstance.on("error", (err) => {
    console.warn("[BullMQ Queue] Error:", err.message);
  });

  return queueInstance;
}

export function createDocumentJobId(documentId: string): string {
  return `doc-${documentId}-${Date.now()}`;
}

export async function enqueueDocumentIngestion(
  data: DocumentIngestionJobData,
  explicitJobId?: string
): Promise<string | undefined> {
  const queue = getDocumentIngestionQueue();
  const jobId = explicitJobId || createDocumentJobId(data.documentId);
  const job = await queue.add("ingest-document", data, {
    jobId,
  });
  return job.id;
}

export async function getIngestionJob(
  jobId?: string
): Promise<Job<DocumentIngestionJobData> | undefined> {
  if (!jobId) return undefined;
  const queue = getDocumentIngestionQueue();
  return queue.getJob(jobId);
}

export async function getIngestionJobState(
  jobId?: string
): Promise<string | null> {
  const job = await getIngestionJob(jobId);
  if (!job) return null;
  return job.getState();
}

export async function cancelDocumentIngestionJob(jobId?: string): Promise<void> {
  if (!jobId) return;
  const queue = getDocumentIngestionQueue();
  const job = await queue.getJob(jobId);
  if (!job) return;

  const state = await job.getState();
  if (state === "waiting" || state === "delayed" || state === "prioritized") {
    await job.remove().catch(() => {});
  }
}

export async function retryIngestionJobById(
  jobId: string
): Promise<Job<DocumentIngestionJobData> | null> {
  const queue = getDocumentIngestionQueue();
  const job = await queue.getJob(jobId);
  if (!job) return null;

  await job.retry();
  return job;
}

export async function getIngestionQueueCounts() {
  const queue = getDocumentIngestionQueue();
  return queue.getJobCounts(
    "waiting",
    "active",
    "completed",
    "failed",
    "delayed"
  );
}

export async function listIngestionJobs(
  states: BullMQJobState[],
  start = 0,
  end = 24
): Promise<BullMQJobSummary[]> {
  const queue = getDocumentIngestionQueue();
  const jobs = await queue.getJobs(states, start, end, true);

  return Promise.all(
    jobs.map(async (job) => ({
      id: job.id ?? "",
      name: job.name,
      state: await job.getState(),
      data: job.data,
      progress: job.progress,
      attemptsMade: job.attemptsMade,
      failedReason: job.failedReason,
      timestamp: job.timestamp,
      processedOn: job.processedOn,
      finishedOn: job.finishedOn,
    }))
  );
}

export async function closeDocumentIngestionQueue(): Promise<void> {
  if (queueInstance) {
    await queueInstance.close().catch(() => {});
    queueInstance = null;
  }
}
