import { Check } from "lucide-react";
import type { DocumentItem, ProcessingStage } from "@/lib/api/types";
import { cn } from "@/lib/cn";

const STEPS: Array<{ key: "uploaded" | ProcessingStage; label: string }> = [
  { key: "uploaded", label: "Uploaded" },
  { key: "extracting", label: "Text extracted" },
  { key: "chunking", label: "Split into chunks" },
  { key: "embedding", label: "Creating embeddings" },
  { key: "indexing", label: "Added to search index" },
];

function getActiveStepIndex(doc: DocumentItem): number {
  if (!doc.stage) return 1;
  const idx = STEPS.findIndex((s) => s.key === doc.stage);
  return idx === -1 ? 1 : idx;
}

export function ProcessingPanel({ doc }: { doc: DocumentItem | undefined }) {
  if (!doc || doc.status !== "processing") {
    return null;
  }

  const activeIdx = getActiveStepIndex(doc);
  const progress = Math.min(100, Math.max(8, doc.progress ?? 35));

  return (
    <aside
      aria-label="Document processing progress"
      className="w-full shrink-0 border-t border-[var(--border)] bg-[var(--surface)] p-5 xl:w-[360px] xl:border-t-0 xl:border-l"
    >
      <div className="mb-5 space-y-1">
        <h2 className="font-heading text-[18px] font-semibold text-[var(--ink)]">
          Now processing
        </h2>
        <p className="truncate text-[13px] font-medium text-[var(--muted)]">
          {doc.name}
        </p>
      </div>

      <ol className="space-y-4">
        {STEPS.map((step, index) => {
          const isDone = index < activeIdx;
          const isActive = index === activeIdx;

          return (
            <li key={step.key} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold",
                  isDone && "bg-[var(--accent)] text-white",
                  isActive &&
                    "bg-[var(--accent-tint)] text-[var(--accent-ink)]",
                  !isDone &&
                    !isActive &&
                    "bg-[var(--track)] text-[var(--muted)]"
                )}
              >
                {isDone ? (
                  <Check className="size-3.5" strokeWidth={2.2} />
                ) : (
                  index + 1
                )}
              </span>

              <div className="min-w-0 flex-1 space-y-1.5">
                <p
                  className={cn(
                    "text-[14px]",
                    isActive
                      ? "font-semibold text-[var(--ink)]"
                      : isDone
                        ? "font-medium text-[var(--ink)]"
                        : "font-medium text-[var(--muted)]"
                  )}
                >
                  {step.label}
                </p>

                {isActive && (
                  <div
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${step.label} progress`}
                    className="h-1 w-full overflow-hidden rounded-full bg-[var(--track)]"
                  >
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <p className="mt-6 rounded-[12px] bg-[var(--bg)] p-3.5 text-[12px] leading-[1.6] text-[var(--muted)]">
        Files are stored securely, split into overlapping chunks, embedded, and
        added to the search index. You can start chatting once a document shows
        Ready.
      </p>
    </aside>
  );
}
