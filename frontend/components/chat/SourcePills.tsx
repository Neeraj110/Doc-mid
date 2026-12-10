"use client";

import type { Citation } from "@/lib/api/types";

interface SourcePillsProps {
  citations: Citation[];
  onSelect: (index: number) => void;
}

export function SourcePills({ citations, onSelect }: SourcePillsProps) {
  if (citations.length === 0) return null;

  return (
    <div className="space-y-2 pt-1">
      <p className="text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
        Sources
      </p>
      <div className="flex flex-wrap gap-2">
        {citations.map((citation) => (
          <button
            key={`${citation.documentId}-${citation.chunkIndex}-${citation.index}`}
            type="button"
            onClick={() => onSelect(citation.index)}
            className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[12px] text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-tint)]"
          >
            <span className="font-bold text-[var(--accent-ink)]">
              {citation.index}
            </span>
            <span className="max-w-[180px] truncate font-medium">
              {citation.documentName}
            </span>
            {typeof citation.page === "number" && (
              <span className="shrink-0 text-[var(--muted)]">
                · p. {citation.page}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
