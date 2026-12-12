"use client";

import { FileUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Message } from "@/lib/api/types";
import { AssistantMessage } from "./AssistantMessage";
import { UserMessage } from "./UserMessage";

const SUGGESTED_QUESTIONS = [
  "Summarize the key takeaways across my uploaded documents.",
  "How much paid leave do new joiners accrue in their first 90 days?",
  "What compliance or approval rules apply to policy updates?",
];

interface MessageListProps {
  messages: Message[];
  streaming: boolean;
  streamingMessageId: string | null;
  readyDocCount: number;
  completionAnnouncement: string;
  onSuggestedQuestion: (question: string) => void;
  onRegenerate: (assistantIndex: number) => void;
  onFeedback: (messageId: string, value: "up" | "down") => void;
  onSelectCitation: (index: number, messageCitations?: Message["citations"]) => void;
  onOpenSourcesSheet: (messageCitations?: Message["citations"], trace?: Message["trace"]) => void;
}

export function MessageList({
  messages,
  streaming,
  streamingMessageId,
  readyDocCount,
  completionAnnouncement,
  onSuggestedQuestion,
  onRegenerate,
  onFeedback,
  onSelectCitation,
  onOpenSourcesSheet,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, streaming]);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-6 [scrollbar-gutter:stable] sm:px-8 sm:py-8">
      {/* Centralized polite live region announced only on completion */}
      <div aria-live="polite" className="visually-hidden">
        {completionAnnouncement}
      </div>

      {messages.length === 0 ? (
        <div className="mx-auto flex max-w-[760px] flex-col items-center justify-center py-12 text-center sm:py-20">
          <h2 className="font-heading text-[24px] font-semibold text-[var(--ink)] sm:text-[28px]">
            Ask anything about your documents
          </h2>
          <p className="mt-2 max-w-md text-[14px] text-[var(--muted)]">
            Answers are retrieved via hybrid search and reranking, with inline
            citations you can inspect.
          </p>

          {readyDocCount === 0 ? (
            <div className="mt-6">
              <Link
                href="/documents"
                className="inline-flex h-[44px] items-center gap-2 rounded-[10px] bg-[var(--accent)] px-5 text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                <FileUp className="size-4" strokeWidth={1.8} aria-hidden="true" />
                Upload documents
              </Link>
            </div>
          ) : (
            <div className="mt-7 grid w-full max-w-xl grid-cols-1 gap-2.5 text-left">
              {SUGGESTED_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => onSuggestedQuestion(question)}
                  className="min-h-[44px] rounded-[18px] border border-[var(--border)] bg-[var(--surface)] px-4.5 py-3 text-[14px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-tint)]/40"
                >
                  {question}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-[760px] space-y-7">
          {messages.map((message, idx) =>
            message.role === "user" ? (
              <UserMessage key={message.id} message={message} />
            ) : (
              <AssistantMessage
                key={message.id}
                message={message}
                streaming={
                  streaming &&
                  (streamingMessageId === message.id ||
                    idx === messages.length - 1)
                }
                onRegenerate={() => onRegenerate(idx)}
                onFeedback={(val) => onFeedback(message.id, val)}
                onSelectCitation={(citationIndex) =>
                  onSelectCitation(citationIndex, message.citations)
                }
                onOpenSourcesSheet={() =>
                  onOpenSourcesSheet(message.citations, message.trace)
                }
              />
            )
          )}
          <div ref={bottomRef} />
        </div>
      )}
    </div>
  );
}
