"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Citation, RetrievalTraceStep } from "@/lib/api/types";
import { RetrievalTrace } from "./RetrievalTrace";
import { SourceCard } from "./SourceCard";

interface SourcesPanelProps {
  citations: Citation[];
  traceSteps?: RetrievalTraceStep[];
  activeCitationIndex: number | null;
}

export function SourcesPanel({
  citations,
  traceSteps,
  activeCitationIndex,
}: SourcesPanelProps) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--surface)]">
      <div className="shrink-0 px-5 pt-5">
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h2 className="font-heading text-[16px] font-semibold text-[var(--ink)]">
            Sources
          </h2>
          <span className="text-[13px] text-[var(--muted)]">
            {citations.length} chunk{citations.length === 1 ? "" : "s"} used
          </span>
        </div>
      </div>

      <Tabs defaultValue="chunks" className="flex min-h-0 flex-1 flex-col gap-0">
        <div className="shrink-0 px-5 pb-4">
          <TabsList className="grid h-9 w-full grid-cols-2 rounded-full bg-[var(--track)] p-1">
            <TabsTrigger
              value="chunks"
              className="h-7 rounded-full text-[13px] font-medium data-active:bg-[var(--surface)] data-active:font-semibold data-active:text-[var(--ink)]"
            >
              Chunks
            </TabsTrigger>
            <TabsTrigger
              value="trace"
              className="h-7 rounded-full text-[13px] font-medium data-active:bg-[var(--surface)] data-active:font-semibold data-active:text-[var(--ink)]"
            >
              Retrieval trace
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="chunks"
          className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pb-5 [scrollbar-gutter:stable]"
        >
          {citations.length === 0 ? (
            <p className="rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px] text-[var(--muted)]">
              Ask a question to inspect the retrieved document chunks and
              relevance scores.
            </p>
          ) : (
            <>
              <div className="space-y-3">
                {citations.map((citation) => (
                  <SourceCard
                    key={`${citation.documentId}-${citation.chunkIndex}-${citation.index}`}
                    citation={citation}
                    active={activeCitationIndex === citation.index}
                  />
                ))}
              </div>
              <div className="border-t border-[var(--border)] pt-4">
                <RetrievalTrace steps={traceSteps} />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent
          value="trace"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 [scrollbar-gutter:stable]"
        >
          <RetrievalTrace steps={traceSteps} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
