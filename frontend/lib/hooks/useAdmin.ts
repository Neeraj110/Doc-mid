"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteAdminDocument,
  getAdminAiAnalytics,
  getAdminCostAnalytics,
  getAdminDashboard,
  getAdminDocuments,
  getAdminJobs,
  getAdminSystemHealth,
  getAdminUsers,
  retryAdminJob,
  updateAdminUserStatus,
  type BullMQJobState,
} from "../api/admin";

export const ADMIN_KEYS = {
  dashboard: ["admin", "dashboard"] as const,
  health: ["admin", "health"] as const,
  users: (params: Record<string, unknown>) => ["admin", "users", params] as const,
  documents: (params: Record<string, unknown>) =>
    ["admin", "documents", params] as const,
  jobs: (state: BullMQJobState) => ["admin", "jobs", state] as const,
  aiAnalytics: (days: number) => ["admin", "analytics", "ai", days] as const,
  costAnalytics: (days: number) => ["admin", "analytics", "costs", days] as const,
};

export function useAdminOverview(enabled: boolean, days = 30) {
  const dashboardQuery = useQuery({
    queryKey: ADMIN_KEYS.dashboard,
    queryFn: getAdminDashboard,
    enabled,
    refetchInterval: 30_000,
  });

  const healthQuery = useQuery({
    queryKey: ADMIN_KEYS.health,
    queryFn: getAdminSystemHealth,
    enabled,
    refetchInterval: 30_000,
  });

  const aiQuery = useQuery({
    queryKey: ADMIN_KEYS.aiAnalytics(days),
    queryFn: () => getAdminAiAnalytics(days),
    enabled,
  });

  const costQuery = useQuery({
    queryKey: ADMIN_KEYS.costAnalytics(days),
    queryFn: () => getAdminCostAnalytics(days),
    enabled,
  });

  return {
    dashboard: dashboardQuery.data,
    health: healthQuery.data,
    aiAnalytics: aiQuery.data,
    costAnalytics: costQuery.data,
    isLoading:
      dashboardQuery.isLoading ||
      healthQuery.isLoading ||
      aiQuery.isLoading ||
      costQuery.isLoading,
    refetchAll: async () => {
      await Promise.all([
        dashboardQuery.refetch(),
        healthQuery.refetch(),
        aiQuery.refetch(),
        costQuery.refetch(),
      ]);
    },
  };
}

export function useAdminUsers(
  enabled: boolean,
  params: {
    page: number;
    q: string;
    isActive: "all" | "true" | "false";
  }
) {
  const queryClient = useQueryClient();

  const usersQuery = useQuery({
    queryKey: ADMIN_KEYS.users(params),
    queryFn: () =>
      getAdminUsers({
        page: params.page,
        limit: 15,
        q: params.q,
        isActive: params.isActive,
      }),
    enabled,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({
      userId,
      isActive,
      blockedReason,
    }: {
      userId: string;
      isActive: boolean;
      blockedReason?: string;
    }) => updateAdminUserStatus(userId, { isActive, blockedReason }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
    },
  });

  return {
    users: usersQuery.data?.users ?? [],
    pagination: usersQuery.data?.pagination,
    isLoading: usersQuery.isLoading,
    updateStatusMutation,
  };
}

export function useAdminDocuments(
  enabled: boolean,
  params: {
    page: number;
    q: string;
    fileType: string;
    status: string;
  }
) {
  const queryClient = useQueryClient();

  const docsQuery = useQuery({
    queryKey: ADMIN_KEYS.documents(params),
    queryFn: () =>
      getAdminDocuments({
        page: params.page,
        limit: 15,
        q: params.q,
        fileType: params.fileType,
        status: params.status,
      }),
    enabled,
  });

  const deleteMutation = useMutation({
    mutationFn: (documentId: string) => deleteAdminDocument(documentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "documents"] });
      void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
    },
  });

  return {
    documents: docsQuery.data?.documents ?? [],
    pagination: docsQuery.data?.pagination,
    isLoading: docsQuery.isLoading,
    deleteMutation,
  };
}

export function useAdminJobs(enabled: boolean, state: BullMQJobState) {
  const queryClient = useQueryClient();

  const jobsQuery = useQuery({
    queryKey: ADMIN_KEYS.jobs(state),
    queryFn: () => getAdminJobs(state),
    enabled,
    refetchInterval: state === "active" || state === "waiting" ? 5000 : false,
  });

  const retryMutation = useMutation({
    mutationFn: (jobId: string) => retryAdminJob(jobId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "jobs"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "documents"] });
      void queryClient.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
    },
  });

  return {
    counts: jobsQuery.data?.counts ?? {},
    jobs: jobsQuery.data?.jobs ?? [],
    isLoading: jobsQuery.isLoading,
    refetch: jobsQuery.refetch,
    retryMutation,
  };
}
