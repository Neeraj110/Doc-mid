"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import type { Citation } from "@/lib/api/types";
import { cn } from "@/lib/cn";

interface SourceCardProps {
  citation: Citation;
  active?: boolean;
}

function renderHighlightedSnippet(
  snippet: string,
  highlights?: Array<[number, number]>
): ReactNode {
  if (!highlights || highlights.length === 0) {
    return snippet;
  }

  const sorted = [...highlights]
    .filter(([start, end]) => start >= 0 && end > start && start < snippet.length)
    .sort((a, b) => a[0] - b[0]);

  if (sorted.length === 0) {
    return snippet;
  }

  const nodes: ReactNode[] = [];
  let cursor = 0;

  sorted.forEach(([start, rawEnd], idx) => {
    const end = Math.min(rawEnd, snippet.length);
    if (start > cursor) {
      nodes.push(
        <Fragment key={`plain-${idx}`}>
          {snippet.slice(cursor, start)}
        </Fragment>
      );
    }
    if (end > start) {
      nodes.push(
        <mark
          key={`mark-${idx}`}
          className="rounded-[3px] bg-[var(--mark)] px-[2px] text-[var(--ink)]"
        >
          {snippet.slice(start, end)}
        </mark>
      );
      cursor = end;
    }
  });

  if (cursor < snippet.length) {
    nodes.push(<Fragment key="tail">{snippet.slice(cursor)}</Fragment>);
  }

  return nodes;
}

export function SourceCard({ citation, active = false }: SourceCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (active && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [active]);

  const locationParts: string[] = [];
  if (typeof citation.page === "number") {
    locationParts.push(`Page ${citation.page}`);
  } else if (citation.section) {
    locationParts.push(citation.section);
  }
  locationParts.push(`Chunk ${citation.chunkIndex}`);

  const scorePct = Math.min(100, Math.max(0, Math.round(citation.score * 100)));

  return (
    <article
      ref={cardRef}
      id={`source-card-${citation.index}`}
      className={cn(
        "rounded-[18px] border bg-[var(--surface)] p-4 transition-shadow",
        active
          ? "border-[var(--accent)] ring-2 ring-[var(--accent)]"
          : "border-[var(--border)]"
      )}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent-tint)] text-[12px] font-semibold text-[var(--accent-ink)]">
            {citation.index}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
              {citation.documentName}
            </p>
            <p className="text-[12px] text-[var(--muted)]">
              {locationParts.join(" · ")}
            </p>
          </div>
        </div>

        <span className="shrink-0 text-[12px] font-semibold text-[var(--accent-ink)]">
          {citation.score.toFixed(2)}
        </span>
      </div>

      <div
        aria-hidden="true"
        className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--track)]"
      >
        <div
          className="h-full rounded-full bg-[var(--accent)]"
          style={{ width: `${scorePct}%` }}
        />
      </div>

      <p className="text-[13px] leading-[1.6] text-[var(--ink-2)]">
        {renderHighlightedSnippet(citation.snippet, citation.highlights)}
      </p>
    </article>
  );
}
