import {
  apiFetch,
  apiFetchAllowStatuses,
  apiFetchWithMeta,
  type PaginationMeta,
} from "./client";

export type BullMQJobState =
  | "waiting"
  | "active"
  | "completed"
  | "failed"
  | "delayed";

export interface AdminDashboardResponse {
  users: {
    total: number;
    active: number;
    blocked: number;
  };
  documents: {
    total: number;
    byStatus: Record<string, number>;
    totalStorageBytes: number;
    totalChunks: number;
  };
  chat: {
    totalConversations: number;
    totalMessages: number;
  };
  queue: Record<string, number>;
  last24h: {
    tokens: number;
    estimatedCostUsd: number;
  };
}

export interface AdminUserRecord {
  _id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  isActive: boolean;
  blockedAt?: string;
  blockedReason?: string;
  storageUsedBytes: number;
  documentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDocumentRecord {
  _id: string;
  title: string;
  originalName: string;
  fileType: "pdf" | "docx" | "csv" | "txt";
  sizeBytes: number;
  status:
    | "pending"
    | "uploading"
    | "queued"
    | "extracting"
    | "chunking"
    | "embedding"
    | "indexed"
    | "failed";
  processingProgress?: number;
  chunkCount?: number;
  errorMessage?: string;
  createdAt: string;
  ownerId?:
    | string
    | {
        _id: string;
        name?: string;
        email?: string;
      };
}

export interface AdminJobRecord {
  id: string;
  name: string;
  state: string;
  data: {
    documentId: string;
    ownerId: string;
  };
  progress: string | boolean | number | object;
  attemptsMade: number;
  failedReason?: string;
  timestamp: number;
  processedOn?: number;
  finishedOn?: number;
}

export interface AdminJobsResponse {
  counts: Record<string, number>;
  jobs: AdminJobRecord[];
}

export interface AdminCostAnalyticsResponse {
  days: number;
  since: string;
  aiCostUsd: number;
  storage: {
    totalBytes: number;
    totalGb: number;
    estimatedMonthlyCostUsd: number;
  };
  totalEstimatedCostUsd: number;
  byModel: Array<{
    _id: string | null;
    calls: number;
    totalTokens: number;
    estimatedCostUsd: number;
  }>;
  dailyTrend: Array<{
    _id: string;
    calls: number;
    totalTokens: number;
    estimatedCostUsd: number;
  }>;
}

export interface AdminAiAnalyticsResponse {
  days: number;
  since: string;
  summary: {
    totalCalls: number;
    totalFailures: number;
    totalTokens: number;
  };
  byAction: Array<{
    _id: string;
    calls: number;
    failures: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    avgLatencyMs: number;
  }>;
  byModel: Array<{
    _id: string | null;
    calls: number;
    totalTokens: number;
    estimatedCostUsd: number;
  }>;
  dailyTrend: Array<{
    _id: string;
    calls: number;
    totalTokens: number;
    estimatedCostUsd: number;
  }>;
}

export interface AdminSystemHealthResponse {
  status: "healthy" | "degraded";
  services: {
    mongodb: { status: "up" | "down"; latencyMs?: number; error?: string };
    redis: { status: "up" | "down"; latencyMs?: number; error?: string };
    worker: { status: "up" | "down"; isRunning: boolean; isPaused: boolean };
  };
  queue: Record<string, number> | null;
  uptimeSeconds: number;
}

export async function getAdminDashboard(): Promise<AdminDashboardResponse> {
  return apiFetch<AdminDashboardResponse>("/admin/dashboard");
}

export async function getAdminUsers(params: {
  page?: number;
  limit?: number;
  q?: string;
  isActive?: "all" | "true" | "false";
}): Promise<{ users: AdminUserRecord[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  qs.set("page", String(params.page ?? 1));
  qs.set("limit", String(params.limit ?? 20));
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.isActive && params.isActive !== "all") {
    qs.set("isActive", params.isActive);
  }

  const res = await apiFetchWithMeta<
    { users: AdminUserRecord[] },
    { pagination?: PaginationMeta }
  >(`/admin/users?${qs.toString()}`);

  return {
    users: res.data.users ?? [],
    pagination: res.meta?.pagination ?? {
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      total: res.data.users?.length ?? 0,
      totalPages: 1,
    },
  };
}

export async function updateAdminUserStatus(
  userId: string,
  payload: { isActive: boolean; blockedReason?: string }
): Promise<AdminUserRecord> {
  const res = await apiFetch<{ user: AdminUserRecord }>(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
  return res.user;
}

export async function getAdminDocuments(params: {
  page?: number;
  limit?: number;
  q?: string;
  fileType?: string;
  status?: string;
}): Promise<{ documents: AdminDocumentRecord[]; pagination: PaginationMeta }> {
  const qs = new URLSearchParams();
  qs.set("page", String(params.page ?? 1));
  qs.set("limit", String(params.limit ?? 20));
  if (params.q?.trim()) qs.set("q", params.q.trim());
  if (params.fileType && params.fileType !== "all") {
    qs.set("fileType", params.fileType);
  }
  if (params.status && params.status !== "all") {
    qs.set("status", params.status);
  }

  const res = await apiFetchWithMeta<
    { documents: AdminDocumentRecord[] },
    { pagination?: PaginationMeta }
  >(`/admin/documents?${qs.toString()}`);

  return {
    documents: res.data.documents ?? [],
    pagination: res.meta?.pagination ?? {
      page: params.page ?? 1,
      limit: params.limit ?? 20,
      total: res.data.documents?.length ?? 0,
      totalPages: 1,
    },
  };
}

export async function deleteAdminDocument(documentId: string): Promise<void> {
  await apiFetch<null>(`/admin/documents/${encodeURIComponent(documentId)}`, {
    method: "DELETE",
  });
}

export async function getAdminJobs(
  state: BullMQJobState = "failed"
): Promise<AdminJobsResponse> {
  const qs = new URLSearchParams({ state, start: "0", end: "49" });
  return apiFetch<AdminJobsResponse>(`/admin/jobs?${qs.toString()}`);
}

export async function retryAdminJob(
  jobId: string
): Promise<{ jobId?: string; documentId?: string }> {
  return apiFetch<{ jobId?: string; documentId?: string }>(
    `/admin/jobs/${encodeURIComponent(jobId)}/retry`,
    { method: "POST" }
  );
}

export async function getAdminAiAnalytics(
  days = 30
): Promise<AdminAiAnalyticsResponse> {
  return apiFetch<AdminAiAnalyticsResponse>(
    `/admin/analytics/ai?days=${encodeURIComponent(String(days))}`
  );
}

export async function getAdminCostAnalytics(
  days = 30
): Promise<AdminCostAnalyticsResponse> {
  return apiFetch<AdminCostAnalyticsResponse>(
    `/admin/analytics/costs?days=${encodeURIComponent(String(days))}`
  );
}

export async function getAdminSystemHealth(): Promise<AdminSystemHealthResponse> {
  return apiFetchAllowStatuses<AdminSystemHealthResponse>("/admin/health", [503]);
}
