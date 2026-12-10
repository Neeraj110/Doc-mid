import { ChevronDown } from "lucide-react";
import { MAX_UPLOAD_SIZE_MB } from "@/lib/schemas";
import { Reveal } from "./Reveal";

const FAQ_ITEMS = [
  {
    q: "Which file types can I upload to DocMind?",
    a: `You can upload PDF, DOCX, and TXT files up to ${MAX_UPLOAD_SIZE_MB} MB each. Text is extracted, split into overlapping chunks, embedded, and indexed automatically.`,
  },
  {
    q: "How does DocMind find answers inside large documents?",
    a: "Each question runs through hybrid search—combining semantic vector search and keyword matching—followed by reranking so the most relevant passages are sent to the model.",
  },
  {
    q: "Can I see the exact source behind every claim?",
    a: "Yes. Every answer includes numbered inline citation chips and source pills. Clicking any citation highlights the exact chunk card, page or section, relevance score, and matched text.",
  },
  {
    q: "Can I limit a conversation to specific documents?",
    a: "Yes. Use the Scope selector in the chat header or composer to search across all ready documents or restrict retrieval to a chosen subset.",
  },
  {
    q: "What happens if my documents do not contain the answer?",
    a: "DocMind grounds responses strictly in your uploaded files. If no supporting passage matches your query, it tells you rather than inventing information.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="mx-auto w-full max-w-[840px] px-8 py-22 lg:py-24">
      <Reveal>
        <p className="mb-3 text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
          FAQ
        </p>
        <h2 className="mb-10 font-heading text-[32px] leading-[1.15] font-extrabold tracking-tight text-[var(--ink)] sm:text-[40px]">
          Common questions
        </h2>
      </Reveal>

      <div className="space-y-3">
        {FAQ_ITEMS.map((item) => (
          <details
            key={item.q}
            className="faq-item rounded-[20px] border border-[var(--border)] bg-[var(--surface)]"
          >
            <summary className="flex min-h-[60px] cursor-pointer items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-[var(--ink)]">
              <span>{item.q}</span>
              <ChevronDown
                className="faq-chevron size-5 shrink-0 text-[var(--muted)]"
                strokeWidth={1.8}
                aria-hidden="true"
              />
            </summary>
            <div className="px-5 pb-5 text-[15px] leading-[1.65] text-[var(--ink-2)]">
              {item.a}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
