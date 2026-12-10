"use client";

import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { AdminJobRecord, BullMQJobState } from "@/lib/api/admin";
import { cn } from "@/lib/cn";

const JOB_STATES: BullMQJobState[] = [
  "failed",
  "active",
  "waiting",
  "delayed",
  "completed",
];

function formatTimestamp(ms?: number): string {
  if (!ms) return "–";
  return new Date(ms).toLocaleString();
}

export function AdminJobsPanel({
  state,
  onStateChange,
  counts,
  jobs,
  isLoading,
  onRetryJob,
  onRefresh,
}: {
  state: BullMQJobState;
  onStateChange: (state: BullMQJobState) => void;
  counts: Record<string, number>;
  jobs: AdminJobRecord[];
  isLoading: boolean;
  onRetryJob: (jobId: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const [retryingId, setRetryingId] = useState<string | null>(null);

  async function handleRetry(jobId: string) {
    setRetryingId(jobId);
    try {
      await onRetryJob(jobId);
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter queue jobs by state"
          className="flex flex-wrap items-center gap-2"
        >
          {JOB_STATES.map((s) => {
            const active = state === s;
            const count = counts[s] ?? 0;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={active}
                onClick={() => onStateChange(s)}
                className={cn(
                  "inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[13px] font-semibold capitalize transition-colors",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-ink)]"
                    : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-2)] hover:bg-[var(--bg)]"
                )}
              >
                <span>{s}</span>
                <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--muted)]">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => void onRefresh()}
          className="h-[44px] gap-2 rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Loading queue jobs"
          className="space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-12 animate-pulse rounded-[10px] bg-[var(--track)]"
            />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-[var(--muted)]">
            No {state} jobs in the queue
          </p>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="BullMQ ingestion jobs table"
          className="overflow-x-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)]"
        >
          <table className="w-full min-w-[740px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border)] text-[12px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">
                <th scope="col" className="px-5 py-3.5">
                  Job ID
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Document ID
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Attempts
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Progress / Reason
                </th>
                <th scope="col" className="px-4 py-3.5">
                  Queued At
                </th>
                <th scope="col" className="px-5 py-3.5 text-right">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-[13px]">
              {jobs.map((job) => (
                <tr key={job.id} className="hover:bg-[var(--bg)]/60">
                  <th
                    scope="row"
                    className="max-w-[210px] truncate px-5 py-4 font-mono text-[12px] font-medium text-[var(--ink)]"
                  >
                    {job.id}
                  </th>
                  <td className="px-4 py-4 font-mono text-[12px] text-[var(--ink-2)]">
                    {job.data?.documentId ?? "–"}
                  </td>
                  <td className="px-4 py-4 text-[var(--ink-2)]">
                    {job.attemptsMade}
                  </td>
                  <td className="max-w-[260px] px-4 py-4">
                    {job.failedReason ? (
                      <p className="truncate text-[var(--err-fg)]" title={job.failedReason}>
                        {job.failedReason}
                      </p>
                    ) : (
                      <span className="text-[var(--ink-2)]">
                        {typeof job.progress === "number"
                          ? `${job.progress}%`
                          : job.state}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-[var(--muted)]">
                    {formatTimestamp(job.timestamp)}
                  </td>
                  <td className="px-5 py-4 text-right">
                    {state === "failed" && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={retryingId === job.id}
                        aria-label={`Retry job ${job.id}`}
                        onClick={() => void handleRetry(job.id)}
                        className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
                      >
                        Retry
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
