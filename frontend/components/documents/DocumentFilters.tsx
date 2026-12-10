"use client";

import { Search } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DocStatus, DocType } from "@/lib/api/types";

interface DocumentFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  type: DocType | "all";
  onTypeChange: (value: DocType | "all") => void;
  status: DocStatus | "all";
  onStatusChange: (value: DocStatus | "all") => void;
}

const DOC_TYPE_LABELS: Record<DocType | "all", string> = {
  all: "All types",
  pdf: "PDF",
  docx: "DOCX",
  csv: "CSV",
  txt: "TXT",
};

const DOC_STATUS_LABELS: Record<
  "all" | "ready" | "processing" | "failed",
  string
> = {
  all: "Any status",
  ready: "Ready",
  processing: "Processing",
  failed: "Failed",
};

export function DocumentFilters({
  search,
  onSearchChange,
  type,
  onTypeChange,
  status,
  onStatusChange,
}: DocumentFiltersProps) {
  return (
    <search className="flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-[360px]">
        <label htmlFor="doc-search" className="visually-hidden">
          Search by file name
        </label>
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--muted)]"
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <input
          id="doc-search"
          type="search"
          placeholder="Search by file name"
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
          value={type}
          items={DOC_TYPE_LABELS}
          onValueChange={(value) => {
            if (value) onTypeChange(value as DocType | "all");
          }}
        >
          <SelectTrigger
            id="doc-type-filter"
            aria-label="Filter by file type"
            className="text-[14px]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            {(Object.entries(DOC_TYPE_LABELS) as [DocType | "all", string][]).map(
              ([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              )
            )}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Select
          value={status}
          items={DOC_STATUS_LABELS}
          onValueChange={(value) => {
            if (value) onStatusChange(value as DocStatus | "all");
          }}
        >
          <SelectTrigger
            id="doc-status-filter"
            aria-label="Filter by status"
            className="text-[14px]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            {(
              Object.entries(DOC_STATUS_LABELS) as [DocStatus | "all", string][]
            ).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </search>
  );
}
