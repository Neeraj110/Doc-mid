"use client";

import { Activity, Coins, Database, FileText, MessageSquare, Users } from "lucide-react";
import type {
  AdminAiAnalyticsResponse,
  AdminCostAnalyticsResponse,
  AdminDashboardResponse,
  AdminSystemHealthResponse,
} from "@/lib/api/admin";
import { cn } from "@/lib/cn";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatUptime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m ${seconds % 60}s`;
}

function ServiceRow({
  label,
  status,
  detail,
}: {
  label: string;
  status: "up" | "down";
  detail?: string;
}) {
  const isUp = status === "up";
  return (
    <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)]/50 px-4 py-3">
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-[var(--ink)]">{label}</p>
        {detail && (
          <p className="truncate text-[12px] text-[var(--muted)]">{detail}</p>
        )}
      </div>
      <span
        className={cn(
          "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold uppercase",
          isUp
            ? "bg-[var(--ok-bg)] text-[var(--ok-fg)]"
            : "bg-[var(--err-bg)] text-[var(--err-fg)]"
        )}
      >
        {status}
      </span>
    </div>
  );
}

export function AdminOverviewPanel({
  dashboard,
  health,
  aiAnalytics,
  costAnalytics,
  isLoading,
}: {
  dashboard?: AdminDashboardResponse;
  health?: AdminSystemHealthResponse;
  aiAnalytics?: AdminAiAnalyticsResponse;
  costAnalytics?: AdminCostAnalyticsResponse;
  isLoading: boolean;
}) {
  if (isLoading && !dashboard) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading admin overview"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {[1, 2, 3, 4].map((card) => (
          <div
            key={card}
            className="h-32 animate-pulse rounded-[18px] border border-[var(--border)] bg-[var(--surface)]"
          />
        ))}
      </div>
    );
  }

  const indexedDocs = dashboard?.documents.byStatus?.indexed ?? 0;
  const failedDocs = dashboard?.documents.byStatus?.failed ?? 0;

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <section aria-labelledby="admin-kpis-heading">
        <h2 id="admin-kpis-heading" className="visually-hidden">
          Platform metrics
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-[var(--muted)]">
              <span className="text-[13px] font-medium">Users</span>
              <Users className="size-4" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-[28px] font-semibold text-[var(--ink)]">
              {dashboard?.users.total ?? 0}
            </p>
            <p className="mt-1 text-[12px] text-[var(--muted)]">
              {dashboard?.users.active ?? 0} active ·{" "}
              {dashboard?.users.blocked ?? 0} blocked
            </p>
          </div>

          <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-[var(--muted)]">
              <span className="text-[13px] font-medium">Documents</span>
              <FileText className="size-4" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-[28px] font-semibold text-[var(--ink)]">
              {dashboard?.documents.total ?? 0}
            </p>
            <p className="mt-1 text-[12px] text-[var(--muted)]">
              {indexedDocs} indexed · {failedDocs} failed ·{" "}
              {formatBytes(dashboard?.documents.totalStorageBytes ?? 0)}
            </p>
          </div>

          <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-[var(--muted)]">
              <span className="text-[13px] font-medium">Chats & Chunks</span>
              <MessageSquare className="size-4" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-[28px] font-semibold text-[var(--ink)]">
              {dashboard?.chat.totalConversations ?? 0}
            </p>
            <p className="mt-1 text-[12px] text-[var(--muted)]">
              {dashboard?.chat.totalMessages ?? 0} messages ·{" "}
              {(dashboard?.documents.totalChunks ?? 0).toLocaleString()} chunks
            </p>
          </div>

          <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex items-center justify-between text-[var(--muted)]">
              <span className="text-[13px] font-medium">Estimated Cost (30d)</span>
              <Coins className="size-4" aria-hidden="true" />
            </div>
            <p className="mt-2 font-heading text-[28px] font-semibold text-[var(--ink)]">
              ${(costAnalytics?.totalEstimatedCostUsd ?? 0).toFixed(4)}
            </p>
            <p className="mt-1 text-[12px] text-[var(--muted)]">
              Last 24h: ${(dashboard?.last24h.estimatedCostUsd ?? 0).toFixed(4)}{" "}
              ({(dashboard?.last24h.tokens ?? 0).toLocaleString()} tokens)
            </p>
          </div>
        </div>
      </section>

      {/* System Health & Queue Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="admin-health-heading"
          className="rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity
                className="size-4 text-[var(--accent-ink)]"
                aria-hidden="true"
              />
              <h2
                id="admin-health-heading"
                className="font-heading text-[16px] font-semibold text-[var(--ink)]"
              >
                System Health
              </h2>
            </div>

            {health && (
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold uppercase",
                  health.status === "healthy"
                    ? "bg-[var(--ok-bg)] text-[var(--ok-fg)]"
                    : "bg-[var(--warn-bg)] text-[var(--warn-fg)]"
                )}
              >
                {health.status} · up {formatUptime(health.uptimeSeconds)}
              </span>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            <ServiceRow
              label="MongoDB"
              status={health?.services.mongodb.status ?? "down"}
              detail={
                health?.services.mongodb.latencyMs !== undefined
                  ? `${health.services.mongodb.latencyMs} ms latency`
                  : health?.services.mongodb.error
              }
            />
            <ServiceRow
              label="Redis"
              status={health?.services.redis.status ?? "down"}
              detail={
                health?.services.redis.latencyMs !== undefined
                  ? `${health.services.redis.latencyMs} ms latency`
                  : health?.services.redis.error
              }
            />
            <ServiceRow
              label="BullMQ Ingestion Worker"
              status={health?.services.worker.status ?? "down"}
              detail={
                health?.services.worker
                  ? health.services.worker.isPaused
                    ? "Paused"
                    : health.services.worker.isRunning
                      ? "Running"
                      : "Stopped"
                  : undefined
              }
            />
          </div>
        </section>

        <section
          aria-labelledby="admin-queue-summary-heading"
          className="rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <div className="flex items-center gap-2">
            <Database
              className="size-4 text-[var(--accent-ink)]"
              aria-hidden="true"
            />
            <h2
              id="admin-queue-summary-heading"
              className="font-heading text-[16px] font-semibold text-[var(--ink)]"
            >
              Ingestion Queue & Storage
            </h2>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(["active", "waiting", "delayed", "completed", "failed"] as const).map(
              (key) => {
                const count =
                  health?.queue?.[key] ?? dashboard?.queue?.[key] ?? 0;
                return (
                  <div
                    key={key}
                    className="rounded-[12px] border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-3"
                  >
                    <p className="text-[11px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">
                      {key}
                    </p>
                    <p className="mt-1 font-heading text-[20px] font-semibold text-[var(--ink)]">
                      {count}
                    </p>
                  </div>
                );
              }
            )}
            <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg)]/50 px-3.5 py-3">
              <p className="text-[11px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">
                S3 Est. / mo
              </p>
              <p className="mt-1 font-heading text-[20px] font-semibold text-[var(--ink)]">
                ${(costAnalytics?.storage.estimatedMonthlyCostUsd ?? 0).toFixed(4)}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* AI Usage by Action */}
      <section
        aria-labelledby="admin-ai-usage-heading"
        className="rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="admin-ai-usage-heading"
            className="font-heading text-[16px] font-semibold text-[var(--ink)]"
          >
            AI Usage Breakdown (Last 30 Days)
          </h2>
          <p className="text-[13px] text-[var(--muted)]">
            {aiAnalytics?.summary.totalCalls ?? 0} calls ·{" "}
            {aiAnalytics?.summary.totalFailures ?? 0} failed ·{" "}
            {(aiAnalytics?.summary.totalTokens ?? 0).toLocaleString()} tokens
          </p>
        </div>

        {!aiAnalytics?.byAction?.length ? (
          <p className="mt-4 text-[14px] text-[var(--muted)]">
            No AI usage logs recorded in the last 30 days.
          </p>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="admin-ai-usage-heading"
            className="mt-4 overflow-x-auto"
          >
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-[12px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Calls
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Failures
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Tokens
                  </th>
                  <th scope="col" className="px-4 py-2.5">
                    Avg Latency
                  </th>
                  <th scope="col" className="py-2.5 pl-4 text-right">
                    Cost (USD)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-[14px]">
                {aiAnalytics.byAction.map((row) => (
                  <tr key={row._id}>
                    <th scope="row" className="py-3 pr-4 font-medium text-[var(--ink)]">
                      {row._id}
                    </th>
                    <td className="px-4 py-3 text-[var(--ink-2)]">{row.calls}</td>
                    <td className="px-4 py-3 text-[var(--ink-2)]">
                      {row.failures}
                    </td>
                    <td className="px-4 py-3 text-[var(--ink-2)]">
                      {row.totalTokens.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-[var(--ink-2)]">
                      {Math.round(row.avgLatencyMs || 0)} ms
                    </td>
                    <td className="py-3 pl-4 text-right font-medium text-[var(--ink)]">
                      ${row.estimatedCostUsd.toFixed(6)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
