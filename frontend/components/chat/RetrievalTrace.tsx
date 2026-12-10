import type { RetrievalTraceStep } from "@/lib/api/types";

const DEFAULT_TRACE_STEPS: RetrievalTraceStep[] = [
  { label: "Question embedded with Gemini" },
  { label: "Vector search and keyword search run together" },
  { label: "Results merged, then reranked" },
  { label: "Top N chunks sent to the model" },
];

export function RetrievalTrace({ steps }: { steps?: RetrievalTraceStep[] }) {
  const displaySteps =
    steps && steps.length > 0 ? steps : DEFAULT_TRACE_STEPS;

  return (
    <div className="space-y-3">
      <p className="text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
        How this answer was found
      </p>
      <ol className="space-y-2.5">
        {displaySteps.map((step, index) => (
          <li
            key={`${step.label}-${index}`}
            className="flex items-start gap-2.5 text-[13px]"
          >
            <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--track)] text-[11px] font-semibold text-[var(--ink)]">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-[var(--ink)]">{step.label}</p>
              {(typeof step.count === "number" ||
                typeof step.ms === "number") && (
                <p className="text-[12px] text-[var(--muted)]">
                  {[
                    typeof step.count === "number"
                      ? `${step.count} chunks`
                      : null,
                    typeof step.ms === "number" ? `${step.ms} ms` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
