"use client";

import { Layers } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Citation, Message } from "@/lib/api/types";
import { CitationChip } from "./CitationChip";
import { MessageActions } from "./MessageActions";
import { SourceCard } from "./SourceCard";
import { SourcePills } from "./SourcePills";

interface AssistantMessageProps {
  message: Message;
  streaming?: boolean;
  onRegenerate?: () => void;
  onFeedback?: (value: "up" | "down") => void;
  onSelectCitation: (index: number) => void;
  onOpenSourcesSheet?: () => void;
}

function renderContentWithCitations(
  content: string,
  citations: Citation[],
  onSelectCitation: (index: number) => void
): ReactNode {
  if (!content) return null;

  const citationMap = new Map(citations.map((c) => [c.index, c]));
  const regex = /\[(\d+)\]/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(content);

  while (match !== null) {
    const start = match.index;
    const rawNum = Number(match[1]);

    if (start > lastIndex) {
      parts.push(
        <Fragment key={`t-${lastIndex}`}>
          {content.slice(lastIndex, start)}
        </Fragment>
      );
    }

    if (citationMap.has(rawNum)) {
      parts.push(
        <CitationChip
          key={`c-${start}-${rawNum}`}
          index={rawNum}
          onSelect={onSelectCitation}
        />
      );
    } else {
      parts.push(
        <Fragment key={`u-${start}`}>{match[0]}</Fragment>
      );
    }

    lastIndex = start + match[0].length;
    match = regex.exec(content);
  }

  if (lastIndex < content.length) {
    parts.push(
      <Fragment key={`t-end`}>{content.slice(lastIndex)}</Fragment>
    );
  }

  return parts;
}

export function AssistantMessage({
  message,
  streaming = false,
  onRegenerate,
  onFeedback,
  onSelectCitation,
  onOpenSourcesSheet,
}: AssistantMessageProps) {
  const citations = message.citations ?? [];
  const firstCitation = citations[0];

  return (
    <div className="flex items-start gap-3.5">
      <span
        aria-hidden="true"
        className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[var(--accent-ink)]"
      >
        <Layers className="size-4" strokeWidth={1.8} />
      </span>

      <div className="min-w-0 flex-1 space-y-3">
        <div className="text-[15px] leading-[1.7] text-[var(--ink)]">
          {message.content ? (
            <p className="whitespace-pre-wrap">
              {renderContentWithCitations(
                message.content,
                citations,
                onSelectCitation
              )}
              {streaming && (
                <span className="streaming-caret" aria-hidden="true" />
              )}
            </p>
          ) : streaming ? (
            <div className="flex items-center gap-2 text-[14px] text-[var(--muted)]">
              <span>Searching documents</span>
              <span className="streaming-caret" aria-hidden="true" />
            </div>
          ) : null}
        </div>

        {citations.length > 0 && (
          <>
            <div className="hidden min-[1100px]:block">
              <SourcePills citations={citations} onSelect={onSelectCitation} />
            </div>

            {/* Compact mobile / narrow-screen inline source preview + Sheet trigger */}
            <div className="space-y-2.5 min-[1100px]:hidden">
              {firstCitation && <SourceCard citation={firstCitation} />}
              {onOpenSourcesSheet && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onOpenSourcesSheet}
                  className="h-[44px] rounded-[10px] border-[var(--border-strong)] px-4 text-[13px] font-semibold"
                >
                  View all {citations.length} sources
                </Button>
              )}
            </div>
          </>
        )}

        {!streaming && message.content && (
          <MessageActions
            content={message.content}
            feedback={message.feedback}
            onRegenerate={onRegenerate}
            onFeedback={onFeedback}
          />
        )}
      </div>
    </div>
  );
}
