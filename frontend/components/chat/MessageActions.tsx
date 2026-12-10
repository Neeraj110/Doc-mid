"use client";

import { Check, Copy, RotateCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { useState } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";

interface MessageActionsProps {
  content: string;
  feedback?: "up" | "down" | null;
  onRegenerate?: () => void;
  onFeedback?: (value: "up" | "down") => void;
}

export function MessageActions({
  content,
  feedback,
  onRegenerate,
  onFeedback,
}: MessageActionsProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard denied
    }
  }

  return (
    <div className="flex items-center gap-1 pt-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              aria-label="Copy answer"
              onClick={handleCopy}
              className="inline-flex size-11 items-center justify-center rounded-[10px] text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]"
            />
          }
        >
          {copied ? (
            <Check
              className="size-4 text-[var(--ok-fg)]"
              strokeWidth={1.8}
              aria-hidden="true"
            />
          ) : (
            <Copy className="size-4" strokeWidth={1.8} aria-hidden="true" />
          )}
        </TooltipTrigger>
        <TooltipContent>{copied ? "Copied" : "Copy"}</TooltipContent>
      </Tooltip>

      {onRegenerate && (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label="Regenerate answer"
                onClick={onRegenerate}
                className="inline-flex size-11 items-center justify-center rounded-[10px] text-[var(--muted)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--ink)]"
              />
            }
          >
            <RotateCw className="size-4" strokeWidth={1.8} aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent>Regenerate</TooltipContent>
        </Tooltip>
      )}

      {onFeedback && (
        <>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label="Good answer"
                  aria-pressed={feedback === "up"}
                  onClick={() => onFeedback("up")}
                  className={cn(
                    "inline-flex size-11 items-center justify-center rounded-[10px] transition-colors hover:bg-[var(--surface)]",
                    feedback === "up"
                      ? "text-[var(--accent-ink)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  )}
                />
              }
            >
              <ThumbsUp className="size-4" strokeWidth={1.8} aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent>Good answer</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label="Bad answer"
                  aria-pressed={feedback === "down"}
                  onClick={() => onFeedback("down")}
                  className={cn(
                    "inline-flex size-11 items-center justify-center rounded-[10px] transition-colors hover:bg-[var(--surface)]",
                    feedback === "down"
                      ? "text-[var(--err-fg)]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  )}
                />
              }
            >
              <ThumbsDown
                className="size-4"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </TooltipTrigger>
            <TooltipContent>Bad answer</TooltipContent>
          </Tooltip>
        </>
      )}
    </div>
  );
}
