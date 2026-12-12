"use client";

import { Menu, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DocumentFilters } from "@/components/documents/DocumentFilters";
import { DocumentTable } from "@/components/documents/DocumentTable";
import { ProcessingPanel } from "@/components/documents/ProcessingPanel";
import { UploadDropzone } from "@/components/documents/UploadDropzone";
import { useShell } from "@/components/shell/ShellContext";
import { SidebarExpandButton } from "@/components/shell/SidebarToggle";
import { CollapsedThemeToggle, ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { DocStatus, DocType } from "@/lib/api/types";
import { useDocuments } from "@/lib/hooks/useDocuments";
import {
  ACCEPTED_FILE_EXTENSIONS,
  ACCEPTED_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
} from "@/lib/schemas";

export default function DocumentsPage() {
  const { openMobileNav } = useShell();
  const headerUploadRef = useRef<HTMLInputElement | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<DocType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<DocStatus | "all">("all");
  const [uploadingFiles, setUploadingFiles] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>(
    {}
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const {
    documents,
    isLoading,
    uploadMutation,
    deleteMutation,
    retryMutation,
    cancelMutation,
  } = useDocuments({
    q: debouncedSearch,
    type: typeFilter,
    status: statusFilter,
  });

  const processingDoc = documents.find((doc) => doc.status === "processing");

  async function handleFilesUpload(files: File[]) {
    const names = files.map((f) => f.name);
    setUploadingFiles(names);
    setUploadProgress(
      Object.fromEntries(names.map((name) => [name, 2]))
    );
    try {
      await uploadMutation.mutateAsync({
        files,
        onProgress: (fileName, percent) => {
          setUploadProgress((prev) => ({ ...prev, [fileName]: percent }));
        },
      });
      toast.add({
        title:
          files.length === 1
            ? `${files[0].name} uploaded`
            : `${files.length} files uploaded`,
        description: "Processing has started.",
        type: "success",
      });
    } catch (error) {
      toast.add({
        title: "Upload failed",
        description:
          error instanceof Error ? error.message : "Could not upload files.",
        type: "error",
      });
    } finally {
      setUploadingFiles([]);
      setUploadProgress({});
    }
  }

  function handleHeaderFileSelection(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const valid: File[] = [];
    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      const validType =
        ACCEPTED_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext)) ||
        ACCEPTED_MIME_TYPES.includes(
          file.type as (typeof ACCEPTED_MIME_TYPES)[number]
        );
      if (!validType) {
        toast.add({
          title: "Unsupported file type",
          description: `${file.name} must be PDF, DOCX, CSV, or TXT.`,
          type: "error",
        });
        continue;
      }
      if (file.size > MAX_UPLOAD_SIZE_BYTES) {
        toast.add({
          title: "File too large",
          description: `${file.name} exceeds ${MAX_UPLOAD_SIZE_MB} MB.`,
          type: "error",
        });
        continue;
      }
      valid.push(file);
    }
    if (valid.length > 0) {
      void handleFilesUpload(valid);
    }
  }

  return (
    <div className="flex flex-1 flex-col xl:flex-row">
      <main className="min-w-0 flex-1">
        {/* Mobile header */}
        <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Open navigation menu"
              onClick={openMobileNav}
              className="size-11 rounded-[10px]"
            >
              <Menu className="size-5" strokeWidth={1.8} aria-hidden="true" />
            </Button>
            <span className="font-heading text-[16px] font-semibold">
              Documents
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Button
              type="button"
              onClick={() => headerUploadRef.current?.click()}
              className="h-[44px] gap-2 rounded-[10px] bg-[var(--accent)] px-3.5 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              <Upload className="size-4" strokeWidth={1.8} aria-hidden="true" />
              Upload
            </Button>
          </div>
        </header>

        <input
          ref={headerUploadRef}
          type="file"
          accept=".pdf,.docx,.csv,.txt"
          multiple
          className="visually-hidden"
          aria-label="Upload PDF, DOCX, CSV, or TXT files"
          onChange={(e) => {
            handleHeaderFileSelection(e.target.files);
            e.target.value = "";
          }}
        />

        <div className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <SidebarExpandButton />
              <CollapsedThemeToggle />
              <div>
                <h1 className="font-heading text-[28px] leading-tight font-semibold text-[var(--ink)]">
                  Documents
                </h1>
                <p className="mt-1 text-[14px] text-[var(--muted)]">
                  {documents.length} documents · ask questions across any of them
                  from Chat
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => headerUploadRef.current?.click()}
              disabled={uploadMutation.isPending}
              className="hidden h-[44px] gap-2 rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)] md:inline-flex"
            >
              <Upload className="size-4" strokeWidth={1.8} aria-hidden="true" />
              Upload files
            </Button>
          </div>

          <UploadDropzone
            onFiles={handleFilesUpload}
            disabled={uploadMutation.isPending}
            uploadingFiles={uploadingFiles}
            uploadProgress={uploadProgress}
          />

          <DocumentFilters
            search={searchInput}
            onSearchChange={setSearchInput}
            type={typeFilter}
            onTypeChange={setTypeFilter}
            status={statusFilter}
            onStatusChange={setStatusFilter}
          />

          {isLoading ? (
            <div
              aria-busy="true"
              aria-label="Loading documents"
              className="space-y-3 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-12 animate-pulse rounded-[10px] bg-[var(--track)]"
                />
              ))}
            </div>
          ) : (
            <DocumentTable
              items={documents}
              onDelete={async (id) => {
                await deleteMutation.mutateAsync(id);
                toast.add({ title: "Document deleted", type: "success" });
              }}
              onRetry={async (id) => {
                await retryMutation.mutateAsync(id);
                toast.add({ title: "Reprocessing started", type: "info" });
              }}
              onCancel={async (id) => {
                await cancelMutation.mutateAsync(id);
                toast.add({ title: "Processing cancelled", type: "info" });
              }}
            />
          )}
        </div>
      </main>

      <ProcessingPanel doc={processingDoc} />
    </div>
  );
}
