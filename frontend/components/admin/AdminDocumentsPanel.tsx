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
import type { AdminDocumentRecord } from "@/lib/api/admin";
import type { PaginationMeta } from "@/lib/api/client";
import { cn } from "@/lib/cn";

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

function getOwnerLabel(owner: AdminDocumentRecord["ownerId"]): string {
  if (!owner) return "Unknown";
  if (typeof owner === "string") return owner;
  return owner.email || owner.name || owner._id;
}

function statusPillClass(status: AdminDocumentRecord["status"]): string {
  if (status === "indexed") {
    return "bg-[var(--ok-bg)] text-[var(--ok-fg)]";
  }
  if (status === "failed") {
    return "bg-[var(--err-bg)] text-[var(--err-fg)]";
  }
  return "bg-[var(--warn-bg)] text-[var(--warn-fg)]";
}

export function AdminDocumentsPanel({
  documents,
  pagination,
  isLoading,
  search,
  onSearchChange,
  fileType,
  onFileTypeChange,
  status,
  onStatusChange,
  page,
  onPageChange,
  onDeleteDocument,
}: {
  documents: AdminDocumentRecord[];
  pagination?: PaginationMeta;
  isLoading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  fileType: string;
  onFileTypeChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  page: number;
  onPageChange: (page: number) => void;
  onDeleteDocument: (documentId: string) => Promise<void>;
}) {
  const [confirmDoc, setConfirmDoc] = useState<AdminDocumentRecord | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  async function handleConfirmDelete() {
    if (!confirmDoc) return;
    setBusyDocId(confirmDoc._id);
    try {
      await onDeleteDocument(confirmDoc._id);
      setConfirmDoc(null);
    } finally {
      setBusyDocId(null);
    }
  }

  return (
    <div className="space-y-4">
      <search className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-[360px]">
          <label htmlFor="admin-doc-search" className="visually-hidden">
            Search all documents
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--muted)]"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <input
            id="admin-doc-search"
            type="search"
            placeholder="Search by document title or file name"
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
            value={fileType}
            items={{
              all: "All types",
              pdf: "PDF",
              docx: "DOCX",
              csv: "CSV",
              txt: "TXT",
            }}
            onValueChange={(value) => {
              if (value) onFileTypeChange(value);
            }}
          >
            <SelectTrigger
              id="admin-doc-type-filter"
              aria-label="Filter documents by type"
              className="text-[14px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="pdf">PDF</SelectItem>
              <SelectItem value="docx">DOCX</SelectItem>
              <SelectItem value="csv">CSV</SelectItem>
              <SelectItem value="txt">TXT</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Select
            value={status}
            items={{
              all: "Any status",
              indexed: "Indexed",
              failed: "Failed",
              queued: "Queued",
              extracting: "Extracting",
              chunking: "Chunking",
              embedding: "Embedding",
            }}
            onValueChange={(value) => {
              if (value) onStatusChange(value);
            }}
          >
            <SelectTrigger
              id="admin-doc-status-filter"
              aria-label="Filter documents by status"
              className="text-[14px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
              <SelectItem value="all">Any status</SelectItem>
              <SelectItem value="indexed">Indexed</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="queued">Queued</SelectItem>
              <SelectItem value="extracting">Extracting</SelectItem>
              <SelectItem value="chunking">Chunking</SelectItem>
              <SelectItem value="embedding">Embedding</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </search>

      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Loading admin documents"
          className="space-y-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-12 animate-pulse rounded-[10px] bg-[var(--track)]"
            />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-[18px] border border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-[var(--muted)]">
            No matching documents found
          </p>
        </div>
      ) : (
        <>
          <div
            tabIndex={0}
            role="region"
            aria-label="All workspace documents table"
            className="hidden overflow-x-auto rounded-[22px] border border-[var(--border)] bg-[var(--surface)] sm:block"
          >
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-[12px] font-semibold tracking-[0.04em] text-[var(--muted)] uppercase">
                  <th scope="col" className="px-5 py-3.5">
                    Document
                  </th>
                  <th scope="col" className="px-4 py-3.5">
                    Owner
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
                {documents.map((doc) => (
                  <tr key={doc._id} className="hover:bg-[var(--bg)]/60">
                    <th scope="row" className="px-5 py-4 font-normal">
                      <p className="max-w-[240px] truncate text-[14px] font-medium text-[var(--ink)]">
                        {doc.originalName}
                      </p>
                      <p className="text-[12px] text-[var(--muted)] uppercase">
                        {doc.fileType}
                      </p>
                    </th>
                    <td className="px-4 py-4 text-[13px] text-[var(--ink-2)]">
                      {getOwnerLabel(doc.ownerId)}
                    </td>
                    <td className="px-4 py-4 text-[14px] whitespace-nowrap text-[var(--ink-2)]">
                      {formatFileSize(doc.sizeBytes)}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold capitalize",
                          statusPillClass(doc.status)
                        )}
                      >
                        {doc.status}
                      </span>
                      {doc.status === "failed" && doc.errorMessage && (
                        <p className="mt-1 max-w-[220px] truncate text-[12px] text-[var(--err-fg)]">
                          {doc.errorMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-4 text-[14px] text-[var(--ink-2)]">
                      {doc.status === "indexed" && typeof doc.chunkCount === "number"
                        ? doc.chunkCount
                        : "–"}
                    </td>
                    <td className="px-4 py-4 text-[14px] whitespace-nowrap text-[var(--muted)]">
                      {formatDate(doc.createdAt)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busyDocId === doc._id}
                        aria-label={`Delete document ${doc.originalName}`}
                        onClick={() => setConfirmDoc(doc)}
                        className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--err-fg)] hover:text-[var(--err-fg)]"
                      >
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 sm:hidden" aria-label="Workspace documents list">
            {documents.map((doc) => (
              <li
                key={doc._id}
                className="space-y-2.5 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                      {doc.originalName}
                    </p>
                    <p className="truncate text-[12px] text-[var(--muted)]">
                      {getOwnerLabel(doc.ownerId)} · {formatFileSize(doc.sizeBytes)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold capitalize",
                      statusPillClass(doc.status)
                    )}
                  >
                    {doc.status}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12px] text-[var(--muted)]">
                    {formatDate(doc.createdAt)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busyDocId === doc._id}
                    aria-label={`Delete document ${doc.originalName}`}
                    onClick={() => setConfirmDoc(doc)}
                    className="h-[44px] rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold"
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-[13px] text-[var(--muted)]">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total}{" "}
            documents)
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
        open={Boolean(confirmDoc)}
        onOpenChange={(open) => {
          if (!open) setConfirmDoc(null);
        }}
      >
        <DialogContent className="rounded-[16px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-[18px] font-semibold">
              Delete document as admin?
            </DialogTitle>
            <DialogDescription>
              This permanently removes &ldquo;{confirmDoc?.originalName}&rdquo;
              from storage and deletes all extracted chunks.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              autoFocus
              className="h-11 rounded-[10px] border-[var(--border-strong)]"
              onClick={() => setConfirmDoc(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busyDocId === confirmDoc?._id}
              onClick={handleConfirmDelete}
              className="h-11 rounded-[10px] bg-[var(--err-solid)] text-white hover:opacity-90"
            >
              Delete document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
