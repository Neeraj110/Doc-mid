export function HeroDemo() {
  return (
    <div className="relative mx-auto w-full max-w-[540px] py-4 lg:py-0">
      {/* Floating file card 1 */}
      <div
        aria-hidden="true"
        className="hero-float-card hero-float-1 absolute -top-5 -left-4 z-10 hidden items-center gap-2 rounded-full border border-[var(--line-dark)] bg-[var(--brand-dark-soft)] px-3.5 py-2 text-[12px] text-white shadow-lg sm:flex"
      >
        <span className="rounded-full bg-[var(--pdf-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--pdf-fg)]">
          PDF
        </span>
        <span className="font-medium">Employee_Handbook.pdf</span>
      </div>

      {/* Floating file card 2 */}
      <div
        aria-hidden="true"
        className="hero-float-card hero-float-2 absolute top-14 -right-5 z-10 hidden items-center gap-2 rounded-full border border-[var(--line-dark)] bg-[var(--brand-dark-soft)] px-3.5 py-2 text-[12px] text-white shadow-lg sm:flex"
      >
        <span className="rounded-full bg-[var(--docx-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--docx-fg)]">
          DOCX
        </span>
        <span className="font-medium">Leave_Policy_v3.docx</span>
      </div>

      {/* Floating file card 3 */}
      <div
        aria-hidden="true"
        className="hero-float-card hero-float-3 absolute -bottom-5 left-6 z-10 hidden items-center gap-2 rounded-full border border-[var(--line-dark)] bg-[var(--brand-dark-soft)] px-3.5 py-2 text-[12px] text-white shadow-lg sm:flex"
      >
        <span className="rounded-full bg-[var(--txt-bg)] px-2 py-0.5 text-[10px] font-bold text-[var(--txt-fg)]">
          TXT
        </span>
        <span className="font-medium">Onboarding_Notes.txt</span>
      </div>

      {/* Miniature product window */}
      <div className="hero-demo-window overflow-hidden rounded-[24px] bg-[var(--surface)] text-[var(--ink)] shadow-[0_30px_70px_rgba(0,0,0,0.45)]">
        {/* Title bar */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="size-2.5 rounded-full bg-[#D1D5DB]" />
            <span className="size-2.5 rounded-full bg-[#D1D5DB]" />
            <span className="size-2.5 rounded-full bg-[#D1D5DB]" />
          </div>
          <span className="truncate text-[13px] font-semibold text-[var(--ink)]">
            New joiner leave policy
          </span>
          <span className="rounded-full bg-[var(--accent-tint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]">
            3 documents
          </span>
        </div>

        {/* Mini chat body */}
        <div className="space-y-4 p-5">
          {/* User bubble */}
          <div className="flex justify-end">
            <p className="hero-demo-question max-w-[85%] rounded-[20px] rounded-br-[6px] bg-[var(--user-bubble-bg)] px-4 py-2.5 text-[13px] leading-[1.5] text-white">
              How much paid leave do new joiners accrue?
            </p>
          </div>

          {/* Assistant answer */}
          <div className="hero-demo-answer space-y-2 text-[13px] leading-[1.6] text-[var(--ink)]">
            <p>
              New joiners accrue 1.5 days of paid time off per completed month
              during probation
              <span className="hero-demo-chip-1 ml-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-[6px] bg-[var(--accent-tint)] px-1.5 text-[11px] font-semibold text-[var(--accent-ink)]">
                1
              </span>
              , unlocked after 30 days of service
              <span className="hero-demo-chip-2 ml-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-[6px] bg-[var(--accent-tint)] px-1.5 text-[11px] font-semibold text-[var(--accent-ink)]">
                2
              </span>
              .
            </p>
          </div>

          {/* Source card */}
          <div className="hero-demo-source rounded-[18px] border border-[var(--border)] bg-[var(--bg)] p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-[6px] bg-[var(--accent-tint)] text-[11px] font-semibold text-[var(--accent-ink)]">
                  1
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-[var(--ink)]">
                    Employee_Handbook.pdf
                  </p>
                  <p className="text-[11px] text-[var(--muted)]">
                    Page 18 · Chunk 62
                  </p>
                </div>
              </div>
              <span className="text-[12px] font-semibold text-[var(--accent-ink)]">
                0.91
              </span>
            </div>

            <div className="mb-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--track)]">
              <div className="hero-score-bar h-full rounded-full bg-[var(--accent)]" />
            </div>

            <p className="text-[12px] leading-[1.55] text-[var(--ink-2)]">
              &ldquo;Full-time staff{" "}
              <mark className="hero-highlight-mark text-[var(--ink)]">
                accrue 1.5 paid time off days per completed calendar month
              </mark>{" "}
              throughout the 90-day onboarding window.&rdquo;
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
