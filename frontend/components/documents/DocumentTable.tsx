"use client";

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
import type { DocType, DocumentItem } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { StatusBadge } from "./StatusBadge";

interface DocumentTableProps {
  items: DocumentItem[];
  onDelete: (id: string) => Promise<void> | void;
  onRetry: (id: string) => Promise<void> | void;
  onCancel: (id: string) => Promise<void> | void;
}

const FILE_TYPE_STYLES: Record<DocType, { label: string; className: string }> = {
  pdf: { label: "PDF", className: "bg-[var(--pdf-bg)] text-[var(--pdf-fg)]" },
  docx: { label: "DOCX", className: "bg-[var(--docx-bg)] text-[var(--docx-fg)]" },
  csv: { label: "CSV", className: "bg-[var(--ok-bg)] text-[var(--ok-fg)]" },
  txt: { label: "TXT", className: "bg-[var(--txt-bg)] text-[var(--txt-fg)]" },
};

function formatFileSize(bytes: number): string {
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

export function DocumentTable({
  items,
  onDelete,
  onRetry,
  onCancel,
}: DocumentTableProps) {
  const [confirmDoc, setConfirmDoc] = useState<DocumentItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center">
        <p className="text-[15px] font-medium text-[var(--muted)]">
          No documents yet
        </p>
      </div>
    );
  }

  async function handleConfirmDelete() {
    if (!confirmDoc) return;
    setBusyId(confirmDoc.id);
    try {
      await onDelete(confirmDoc.id);
      setConfirmDoc(null);
    } finally {
      setBusyId(null);
    }
  }

  function renderAction(doc: DocumentItem) {
    const isBusy = busyId === doc.id;

    if (doc.status === "processing" || doc.status === "uploaded") {
      return (
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          aria-label={`Cancel processing ${doc.name}`}
          onClick={async () => {
            setBusyId(doc.id);
            try {
              await onCancel(doc.id);
            } finally {
              setBusyId(null);
            }
          }}
          className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
        >
          Cancel
        </Button>
      );
    }

    if (doc.status === "failed") {
      return (
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          aria-label={`Retry processing ${doc.name}`}
          onClick={async () => {
            setBusyId(doc.id);
            try {
              await onRetry(doc.id);
            } finally {
              setBusyId(null);
            }
          }}
          className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
        >
          Retry
        </Button>
      );
    }

    return (
      <Button
        type="button"
        variant="outline"
        disabled={isBusy}
        aria-label={`Delete document ${doc.name}`}
        onClick={() => setConfirmDoc(doc)}
        className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--err-fg)] hover:text-[var(--err-fg)]"
      >
        Delete
      </Button>
    );
  }

  return (
    <>
      {/* Desktop / Tablet semantic table */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Documents table"
        className="hidden overflow-x-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)] sm:block"
      >
        <table className="w-full min-w-[660px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--border)] text-[12px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">
              <th scope="col" className="px-5 py-3.5">
                Name
              </th>
              <th scope="col" className="px-4 py-3.5">
                Size
              </th>
              <th scope="col" className="px-4 py-3.5">
                Status
              </th>
              <th scope="col" className="px-4 py-3.5">
                Chunks
              </th>
              <th scope="col" className="px-4 py-3.5">
                Uploaded
              </th>
              <th scope="col" className="px-5 py-3.5 text-right">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((doc) => {
              const chip = FILE_TYPE_STYLES[doc.type] ?? FILE_TYPE_STYLES.txt;
              return (
                <tr key={doc.id} className="hover:bg-[var(--bg)]/60">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "inline-flex size-9 shrink-0 items-center justify-center rounded-[8px] text-[11px] font-bold",
                          chip.className
                        )}
                      >
                        {chip.label}
                      </span>
                      <span className="max-w-[260px] truncate text-[14px] font-medium text-[var(--ink)]">
                        {doc.name}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-[14px] whitespace-nowrap text-[var(--ink-2)]">
                    {formatFileSize(doc.sizeBytes)}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge
                      status={doc.status}
                      stage={doc.stage}
                      error={doc.error}
                    />
                  </td>
                  <td className="px-4 py-4 text-[14px] whitespace-nowrap text-[var(--ink-2)]">
                    {doc.status === "ready" && typeof doc.chunkCount === "number"
                      ? doc.chunkCount
                      : "–"}
                  </td>
                  <td className="px-4 py-4 text-[14px] whitespace-nowrap text-[var(--muted)]">
                    {formatDate(doc.createdAt)}
                  </td>
                  <td className="px-5 py-4 text-right">{renderAction(doc)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile card list (< 640px) */}
      <ul className="space-y-3 sm:hidden" aria-label="Documents list">
        {items.map((doc) => {
          const chip = FILE_TYPE_STYLES[doc.type] ?? FILE_TYPE_STYLES.txt;
          return (
            <li
              key={doc.id}
              className="space-y-3 rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "inline-flex size-9 shrink-0 items-center justify-center rounded-[8px] text-[11px] font-bold",
                      chip.className
                    )}
                  >
                    {chip.label}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                      {doc.name}
                    </p>
                    <p className="text-[12px] text-[var(--muted)]">
                      {formatFileSize(doc.sizeBytes)} ·{" "}
                      {doc.status === "ready" &&
                      typeof doc.chunkCount === "number"
                        ? `${doc.chunkCount} chunks`
                        : formatDate(doc.createdAt)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <StatusBadge
                  status={doc.status}
                  stage={doc.stage}
                  error={doc.error}
                />
                {renderAction(doc)}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Delete confirmation Dialog */}
      <Dialog
        open={Boolean(confirmDoc)}
        onOpenChange={(open) => {
          if (!open) setConfirmDoc(null);
        }}
      >
        <DialogContent className="rounded-[16px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-[18px] font-semibold">
              Delete document?
            </DialogTitle>
            <DialogDescription>
              This removes &ldquo;{confirmDoc?.name}&rdquo; along with all its
              extracted chunks and embeddings.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-[10px] border-[var(--border-strong)]"
              onClick={() => setConfirmDoc(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busyId === confirmDoc?.id}
              onClick={handleConfirmDelete}
              className="h-11 rounded-[10px] bg-[var(--err-solid)] text-white hover:opacity-90"
            >
              Delete document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
