"use client";

import { UploadCloud } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import {
  ACCEPTED_FILE_EXTENSIONS,
  ACCEPTED_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
} from "@/lib/schemas";

interface UploadDropzoneProps {
  onFiles: (files: File[]) => void | Promise<void>;
  disabled?: boolean;
  uploadingFiles?: string[];
  uploadProgress?: Record<string, number>;
}

function isSupportedFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  const extMatch = ACCEPTED_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext));
  const mimeMatch = ACCEPTED_MIME_TYPES.includes(
    file.type as (typeof ACCEPTED_MIME_TYPES)[number]
  );
  return extMatch || mimeMatch;
}

export function UploadDropzone({
  onFiles,
  disabled = false,
  uploadingFiles = [],
  uploadProgress = {},
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  function validateAndEmit(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const validFiles: File[] = [];
    for (const file of Array.from(fileList)) {
      if (!isSupportedFile(file)) {
        toast.add({
          title: "Unsupported file type",
          description: `${file.name} is not a PDF, DOCX, CSV, or TXT file.`,
          type: "error",
        });
        continue;
      }

      if (file.size > MAX_UPLOAD_SIZE_BYTES) {
        toast.add({
          title: "File too large",
          description: `${file.name} exceeds the ${MAX_UPLOAD_SIZE_MB} MB size limit.`,
          type: "error",
        });
        continue;
      }

      validFiles.push(file);
    }

    if (validFiles.length > 0) {
      void onFiles(validFiles);
    }
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,.csv,.txt"
        multiple
        className="visually-hidden"
        aria-label="Choose PDF, DOCX, CSV, or TXT files to upload"
        disabled={disabled}
        onChange={(e) => {
          validateAndEmit(e.target.files);
          e.target.value = "";
        }}
      />

      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled) {
            validateAndEmit(e.dataTransfer.files);
          }
        }}
        className={cn(
          "flex w-full flex-col items-center justify-center rounded-[24px] border-2 border-dashed p-7 text-center transition-colors",
          isDragging
            ? "border-[var(--accent)] bg-[var(--accent-tint)]"
            : "border-[var(--border-strong)] bg-[var(--surface)] hover:border-[var(--accent)]"
        )}
      >
        <span
          aria-hidden="true"
          className="mb-3 inline-flex size-11 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[var(--accent-ink)]"
        >
          <UploadCloud className="size-5" strokeWidth={1.8} />
        </span>
        <span className="text-[15px] font-semibold text-[var(--ink)]">
          Drop PDF, DOCX, CSV or TXT files here
        </span>
        <span className="mt-1 text-[13px] text-[var(--muted)]">
          or choose files from your computer. Up to {MAX_UPLOAD_SIZE_MB} MB each.
        </span>
      </button>

      {uploadingFiles.length > 0 && (
        <ul
          aria-label="Active uploads"
          className="space-y-2 rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4"
        >
          {uploadingFiles.map((fileName) => {
            const pct = uploadProgress[fileName] ?? 5;
            return (
              <li key={fileName} className="space-y-1.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[var(--ink)]">
                    Uploading {fileName}
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--accent-ink)]">
                    {pct}%
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--track)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-200"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
