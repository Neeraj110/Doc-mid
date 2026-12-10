import { Check } from "lucide-react";
import { Reveal } from "./Reveal";

const BULLETS = [
  "File name, page number, and chunk index on every reference",
  "Normalized relevance score calculated after reranking",
  "Exact matching passage highlighted inside the source excerpt",
];

export function CitationShowcase() {
  return (
    <section className="bg-[var(--brand-dark)] text-white">
      <div className="overflow-hidden leading-none" aria-hidden="true">
        <svg
          viewBox="0 0 1440 48"
          fill="none"
          preserveAspectRatio="none"
          className="block h-8 w-full sm:h-12"
        >
          <path
            d="M0 48C480 0 960 0 1440 48V0H0V48Z"
            fill="var(--bg)"
          />
        </svg>
      </div>

      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-12 px-8 py-18 lg:grid-cols-2 lg:py-22">
        <Reveal className="space-y-6">
          <p className="text-[12px] font-semibold tracking-[0.06em] text-[var(--accent-on-dark)] uppercase">
            Source citations
          </p>
          <h2 className="font-heading text-[32px] leading-[1.15] font-extrabold tracking-tight text-white sm:text-[40px]">
            Every claim traced back to its passage
          </h2>
          <p className="text-[17px] leading-[1.6] text-[var(--text-on-dark)]">
            Never guess where an AI answer came from. Click any citation chip
            to inspect the exact source chunk and verify it yourself.
          </p>
          <ul className="space-y-3 pt-1">
            {BULLETS.map((bullet) => (
              <li
                key={bullet}
                className="flex items-start gap-3 text-[15px] text-[#C5CCDD]"
              >
                <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink-soft)] text-[var(--accent-on-dark)]">
                  <Check className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal>
          <div className="rounded-[24px] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-7 shrink-0 items-center rounded-full bg-[var(--pdf-bg)] px-2.5 text-[11px] font-bold text-[var(--pdf-fg)]">
                  PDF
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-[var(--ink)]">
                    Employee_Handbook_2026.pdf
                  </p>
                  <p className="text-[12px] text-[var(--muted)]">
                    Page 18 · Chunk 62
                  </p>
                </div>
              </div>
              <span className="text-[13px] font-semibold text-[var(--accent-ink)]">
                0.91
              </span>
            </div>

            <div className="mb-4 h-1 w-full overflow-hidden rounded-full bg-[var(--track)]">
              <div className="citation-score-fill h-full w-[91%] rounded-full bg-[var(--accent)]" />
            </div>

            <p className="text-[14px] leading-[1.7] text-[var(--ink-2)]">
              Paid time off requests may be submitted once the employee completes
              30 calendar days of active service.{" "}
              <mark className="hero-highlight-mark citation-highlight-sweep text-[var(--ink)]">
                Medical and sick leave balances are accessible starting on day
                one of employment
              </mark>{" "}
              and require manager notification via the HR portal.
            </p>
          </div>
        </Reveal>
      </div>

      <div className="overflow-hidden leading-none" aria-hidden="true">
        <svg
          viewBox="0 0 1440 48"
          fill="none"
          preserveAspectRatio="none"
          className="block h-8 w-full sm:h-12"
        >
          <path
            d="M0 0C480 48 960 48 1440 0V48H0V0Z"
            fill="var(--bg)"
          />
        </svg>
      </div>
    </section>
  );
}
