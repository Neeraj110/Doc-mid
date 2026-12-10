import { AlertCircle, CheckCircle2, Clock, Loader2 } from "lucide-react";
import type { DocStatus, ProcessingStage } from "@/lib/api/types";
import { cn } from "@/lib/cn";

const STAGE_LABELS: Record<ProcessingStage, string> = {
  extracting: "Extracting text",
  chunking: "Splitting into chunks",
  embedding: "Creating embeddings",
  indexing: "Adding to search index",
};

interface StatusBadgeProps {
  status: DocStatus;
  stage?: ProcessingStage;
  error?: string;
}

export function StatusBadge({ status, stage, error }: StatusBadgeProps) {
  let label = "Uploaded";
  let badgeClass = "bg-[var(--accent-tint)] text-[var(--accent-ink)]";
  let Icon = Clock;

  if (status === "ready") {
    label = "Ready";
    badgeClass = "bg-[var(--ok-bg)] text-[var(--ok-fg)]";
    Icon = CheckCircle2;
  } else if (status === "processing") {
    label = "Processing";
    badgeClass = "bg-[var(--warn-bg)] text-[var(--warn-fg)]";
    Icon = Loader2;
  } else if (status === "failed") {
    label = "Failed";
    badgeClass = "bg-[var(--err-bg)] text-[var(--err-fg)]";
    Icon = AlertCircle;
  }

  const note =
    status === "processing" && stage
      ? STAGE_LABELS[stage]
      : status === "failed" && error
        ? error
        : null;

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <span
        className={cn(
          "inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold",
          badgeClass
        )}
      >
        <Icon
          className={cn(
            "size-3.5 shrink-0",
            status === "processing" && "motion-safe:animate-spin"
          )}
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <span>{label}</span>
      </span>
      {note && <span className="text-[12px] text-[var(--muted)]">{note}</span>}
    </div>
  );
}
