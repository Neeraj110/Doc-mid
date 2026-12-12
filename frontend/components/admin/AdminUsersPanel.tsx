"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminUserRecord } from "@/lib/api/admin";
import type { PaginationMeta } from "@/lib/api/client";
import { cn } from "@/lib/cn";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AdminUsersPanel({
  currentUserId,
  users,
  pagination,
  isLoading,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  page,
  onPageChange,
  onUpdateStatus,
  isUpdating,
}: {
  currentUserId: string;
  users: AdminUserRecord[];
  pagination?: PaginationMeta;
  isLoading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: "all" | "true" | "false";
  onStatusFilterChange: (value: "all" | "true" | "false") => void;
  page: number;
  onPageChange: (page: number) => void;
  onUpdateStatus: (payload: {
    userId: string;
    isActive: boolean;
    blockedReason?: string;
  }) => Promise<void>;
  isUpdating: boolean;
}) {
  const [blockTarget, setBlockTarget] = useState<AdminUserRecord | null>(null);
  const [blockedReason, setBlockedReason] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  async function handleConfirmBlock() {
    if (!blockTarget) return;
    setBusyUserId(blockTarget._id);
    try {
      await onUpdateStatus({
        userId: blockTarget._id,
        isActive: false,
        blockedReason: blockedReason.trim() || undefined,
      });
      setBlockTarget(null);
      setBlockedReason("");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleActivate(user: AdminUserRecord) {
    setBusyUserId(user._id);
    try {
      await onUpdateStatus({ userId: user._id, isActive: true });
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-4">
      <search className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-[360px]">
          <label htmlFor="admin-user-search" className="visually-hidden">
            Search users by name or email
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--muted)]"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <input
            id="admin-user-search"
            type="search"
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-[44px] w-full rounded-full border border-[var(--border-strong)] bg-[var(--surface)] pr-4 pl-10 text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
        </div>

        <div>
          <Select
            value={statusFilter}
            items={{
              all: "All statuses",
              true: "Active only",
              false: "Blocked only",
            }}
            onValueChange={(value) => {
              if (value) onStatusFilterChange(value as "all" | "true" | "false");
            }}
          >
            <SelectTrigger
              id="admin-user-status-filter"
              aria-label="Filter users by status"
              className="text-[14px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="true">Active only</SelectItem>
              <SelectItem value="false">Blocked only</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </search>

      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Loading users"
          className="space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-12 animate-pulse rounded-[10px] bg-[var(--track)]"
            />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-[var(--muted)]">
            No matching users found
          </p>
        </div>
      ) : (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-label="Users management table"
            className="hidden overflow-x-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)] sm:block"
          >
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-[12px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">
                  <th scope="col" className="px-5 py-3.5">
                    User
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Role
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Docs / Storage
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Joined
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {users.map((u) => {
                  const isSelf = u._id === currentUserId;
                  const rowBusy = busyUserId === u._id || isUpdating;
                  return (
                    <tr key={u._id} className="hover:bg-[var(--bg)]/60">
                      <th scope="row" className="px-5 py-4 font-normal">
                        <p className="text-[14px] font-medium text-[var(--ink)]">
                          {u.name}
                        </p>
                        <p className="text-[12px] text-[var(--muted)]">
                          {u.email}
                        </p>
                      </th>
                      <td className="px-4 py-4">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold capitalize",
                            u.role === "admin"
                              ? "bg-[var(--accent-tint)] text-[var(--accent-ink)]"
                              : "bg-[var(--track)] text-[var(--ink-2)]"
                          )}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
                            u.isActive
                              ? "bg-[var(--ok-bg)] text-[var(--ok-fg)]"
                              : "bg-[var(--err-bg)] text-[var(--err-fg)]"
                          )}
                        >
                          {u.isActive ? "Active" : "Blocked"}
                        </span>
                        {!u.isActive && u.blockedReason && (
                          <p className="mt-1 max-w-[200px] truncate text-[12px] text-[var(--muted)]">
                            {u.blockedReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4 text-[14px] whitespace-nowrap text-[var(--ink-2)]">
                        {u.documentCount} docs · {formatBytes(u.storageUsedBytes)}
                      </td>
                      <td className="px-4 py-4 text-[14px] whitespace-nowrap text-[var(--muted)]">
                        {formatDate(u.createdAt)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        {u.isActive ? (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={isSelf || rowBusy}
                            aria-label={`Block user ${u.name}`}
                            onClick={() => {
                              setBlockedReason("");
                              setBlockTarget(u);
                            }}
                            className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--err-fg)] hover:text-[var(--err-fg)]"
                          >
                            {isSelf ? "You" : "Block"}
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={rowBusy}
                            aria-label={`Activate user ${u.name}`}
                            onClick={() => void handleActivate(u)}
                            className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
                          >
                            Activate
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 sm:hidden" aria-label="Users list">
            {users.map((u) => {
              const isSelf = u._id === currentUserId;
              const rowBusy = busyUserId === u._id || isUpdating;
              return (
                <li
                  key={u._id}
                  className="space-y-3 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                        {u.name}
                      </p>
                      <p className="truncate text-[12px] text-[var(--muted)]">
                        {u.email}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
                        u.isActive
                          ? "bg-[var(--ok-bg)] text-[var(--ok-fg)]"
                          : "bg-[var(--err-bg)] text-[var(--err-fg)]"
                      )}
                    >
                      {u.isActive ? "Active" : "Blocked"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[12px] text-[var(--muted)]">
                      {u.role} · {u.documentCount} docs ·{" "}
                      {formatBytes(u.storageUsedBytes)}
                    </p>
                    {u.isActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSelf || rowBusy}
                        aria-label={`Block user ${u.name}`}
                        onClick={() => {
                          setBlockedReason("");
                          setBlockTarget(u);
                        }}
                        className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
                      >
                        {isSelf ? "You" : "Block"}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={rowBusy}
                        aria-label={`Activate user ${u.name}`}
                        onClick={() => void handleActivate(u)}
                        className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
                      >
                        Activate
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-[13px] text-[var(--muted)]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} users)
          </p>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={page >= pagination.totalPages}
              onClick={() => onPageChange(page + 1)}
              className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog
        open={Boolean(blockTarget)}
        onOpenChange={(open) => {
          if (!open) setBlockTarget(null);
        }}
      >
        <DialogContent className="rounded-[16px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-[18px] font-semibold">
              Block user account?
            </DialogTitle>
            <DialogDescription>
              This immediately revokes active sessions for{" "}
              <span className="font-medium text-[var(--ink)]">
                {blockTarget?.email}
              </span>
              .
            </DialogDescription>
          </DialogHeader>

          <div>
            <label
              htmlFor="admin-block-reason"
              className="mb-1.5 block text-[13px] font-medium text-[var(--ink)]"
            >
              Reason (optional)
            </label>
            <input
              id="admin-block-reason"
              type="text"
              maxLength={300}
              placeholder="e.g. Policy violation"
              value={blockedReason}
              onChange={(e) => setBlockedReason(e.target.value)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-input)] bg-[var(--surface)] px-3.5 text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              autoFocus
              className="h-11 rounded-[10px] border-[var(--border-strong)]"
              onClick={() => setBlockTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busyUserId === blockTarget?._id}
              onClick={handleConfirmBlock}
              className="h-11 rounded-[10px] bg-[var(--err-solid)] text-white hover:opacity-90"
            >
              Block user
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
