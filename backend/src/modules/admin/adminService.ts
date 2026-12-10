import { checkMongoHealth } from "../../config/db.js";
import {
  getIngestionJob,
  getIngestionQueueCounts,
  listIngestionJobs,
} from "../../infrastructure/queue/documentQueue.js";
import { checkRedisHealth } from "../../infrastructure/queue/redisConnection.js";
import { deleteS3Object } from "../../infrastructure/storage/s3StorageService.js";
import { DocumentModel } from "../../models/documentModel.js";
import { ApiError } from "../../utils/apiError.js";
import { getWorkerHealth } from "../../workers/documentWorker.js";
import {
  adminSoftDeleteDocument,
  aggregateUsageAnalytics,
  findActiveDocumentById,
  getPlatformCounts,
  queryAdminDocuments,
  queryAdminUsers,
  updateUserActiveStatus,
} from "./adminRepository.js";
import type {
  AdminDocumentsQuery,
  AdminJobsQuery,
  AdminUsersQuery,
  UpdateUserStatusInput,
} from "./adminTypes.js";

const S3_STANDARD_COST_PER_GB_MONTH_USD = 0.023;

export async function getAdminDashboard() {
  const [counts, analytics] = await Promise.all([
    getPlatformCounts(),
    aggregateUsageAnalytics(1),
  ]);

  let queueCounts: Record<string, number> = {};
  try {
    queueCounts = await getIngestionQueueCounts();
  } catch {
    queueCounts = {};
  }

  const last24hCostUsd = analytics.byAction.reduce(
    (sum, item) => sum + item.estimatedCostUsd,
    0
  );
  const last24hTokens = analytics.byAction.reduce(
    (sum, item) => sum + item.totalTokens,
    0
  );

  return {
    ...counts,
    queue: queueCounts,
    last24h: {
      tokens: last24hTokens,
      estimatedCostUsd: Number(last24hCostUsd.toFixed(6)),
    },
  };
}

export async function getAdminUsers(query: AdminUsersQuery) {
  const { users, total } = await queryAdminUsers(query);
  return {
    users,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function setAdminUserStatus(
  adminUserId: string,
  targetUserId: string,
  input: UpdateUserStatusInput
) {
  if (adminUserId === targetUserId && !input.isActive) {
    throw ApiError.badRequest("Admins cannot block their own account.");
  }

  const updated = await updateUserActiveStatus(targetUserId, input);
  if (!updated) {
    throw ApiError.notFound("User not found.");
  }
  return updated;
}

export async function getAdminDocuments(query: AdminDocumentsQuery) {
  const { documents, total } = await queryAdminDocuments(query);
  return {
    documents,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function deleteAdminDocument(documentId: string): Promise<void> {
  const doc = await findActiveDocumentById(documentId);
  if (!doc) {
    throw ApiError.notFound("Document not found.");
  }

  await deleteS3Object(doc.storageKey).catch(() => {});

  const wasCounted = doc.status !== "pending" && doc.status !== "uploading";
  await adminSoftDeleteDocument(doc._id, doc.ownerId, doc.sizeBytes, wasCounted);
}

export async function getAdminJobs(query: AdminJobsQuery) {
  const [counts, jobs] = await Promise.all([
    getIngestionQueueCounts(),
    listIngestionJobs([query.state], query.start, query.end),
  ]);
  return { counts, jobs };
}

export async function retryAdminFailedJob(jobId: string) {
  const job = await getIngestionJob(jobId);
  if (!job) {
    throw ApiError.notFound("Job not found in BullMQ queue.");
  }

  if (job.data?.documentId) {
    const doc = await DocumentModel.findById(job.data.documentId).select(
      "jobId status isDeleted"
    );
    if (!doc || doc.isDeleted) {
      throw ApiError.notFound("Document not found.");
    }
    if (
      doc.jobId &&
      doc.jobId !== jobId &&
      ["queued", "extracting", "chunking", "embedding"].includes(doc.status)
    ) {
      throw ApiError.conflict(
        "Document already has a newer active ingestion job."
      );
    }

    await DocumentModel.updateOne(
      { _id: job.data.documentId },
      {
        $set: {
          status: "queued",
          processingProgress: 0,
          jobId: job.id,
        },
        $unset: {
          errorMessage: "",
          activeIngestionRunId: "",
          ingestionLeaseExpiresAt: "",
        },
      }
    );
  }

  await job.retry();

  return { jobId: job.id, documentId: job.data?.documentId };
}

export async function getAdminAiAnalytics(days: number) {
  const data = await aggregateUsageAnalytics(days);
  const totalTokens = data.byAction.reduce((s, r) => s + r.totalTokens, 0);
  const totalCalls = data.byAction.reduce((s, r) => s + r.calls, 0);
  const totalFailures = data.byAction.reduce((s, r) => s + r.failures, 0);

  return {
    days,
    since: data.since,
    summary: {
      totalCalls,
      totalFailures,
      totalTokens,
    },
    byAction: data.byAction,
    byModel: data.byModel,
    dailyTrend: data.dailyTrend,
  };
}

export async function getAdminCostAnalytics(days: number) {
  const data = await aggregateUsageAnalytics(days);

  const aiCostUsd = data.byAction.reduce(
    (s, r) => s + r.estimatedCostUsd,
    0
  );
  const storageGb = data.totalStorageBytes / (1024 * 1024 * 1024);
  const estimatedMonthlyStorageCostUsd =
    storageGb * S3_STANDARD_COST_PER_GB_MONTH_USD;

  return {
    days,
    since: data.since,
    aiCostUsd: Number(aiCostUsd.toFixed(6)),
    storage: {
      totalBytes: data.totalStorageBytes,
      totalGb: Number(storageGb.toFixed(4)),
      estimatedMonthlyCostUsd: Number(
        estimatedMonthlyStorageCostUsd.toFixed(4)
      ),
    },
    totalEstimatedCostUsd: Number(
      (aiCostUsd + estimatedMonthlyStorageCostUsd).toFixed(6)
    ),
    byModel: data.byModel,
    dailyTrend: data.dailyTrend,
  };
}

export async function getAdminSystemHealth() {
  const [mongodb, redis, queueCounts] = await Promise.all([
    checkMongoHealth(),
    checkRedisHealth(),
    getIngestionQueueCounts().catch(() => null),
  ]);

  const worker = getWorkerHealth();
  const overall =
    mongodb.status === "up" && redis.status === "up" && worker.status === "up"
      ? "healthy"
      : "degraded";

  return {
    status: overall,
    services: {
      mongodb,
      redis,
      worker,
    },
    queue: queueCounts,
    uptimeSeconds: Math.round(process.uptime()),
  };
}
