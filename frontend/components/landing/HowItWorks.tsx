import { Reveal } from "./Reveal";

const STEPS = [
  {
    number: "01",
    title: "Upload",
    body: "Store PDF, DOCX, and TXT files securely in your private document workspace.",
  },
  {
    number: "02",
    title: "Process",
    body: "Extract text, split into overlapping chunks, and embed passages with Gemini.",
  },
  {
    number: "03",
    title: "Ask",
    body: "Combine vector and keyword hybrid search, then rerank candidate chunks.",
  },
  {
    number: "04",
    title: "Verify",
    body: "Read cited answers with direct links back to each matching page and passage.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto w-full max-w-[1200px] px-8 py-22 lg:py-24">
      <Reveal>
        <p className="mb-3 text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
          How it works
        </p>
        <h2 className="mb-12 max-w-2xl font-heading text-[32px] leading-[1.15] font-extrabold tracking-tight text-[var(--ink)] sm:text-[40px]">
          From upload to cited answer in four steps
        </h2>
      </Reveal>

      <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step) => (
          <Reveal key={step.number} className="space-y-3">
            <div className="step-accent-line h-[3px] w-full bg-[var(--accent)]" />
            <p className="pt-2 font-heading text-[14px] font-extrabold text-[var(--accent-ink)]">
              {step.number}
            </p>
            <h3 className="font-heading text-[20px] font-bold text-[var(--ink)]">
              {step.title}
            </h3>
            <p className="text-[15px] leading-[1.6] text-[var(--ink-2)]">
              {step.body}
            </p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
