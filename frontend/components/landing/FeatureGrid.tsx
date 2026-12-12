import {
  ArrowUpDown,
  FileSearch,
  FolderCog,
  History,
  Quote,
  Target,
} from "lucide-react";
import { Reveal } from "./Reveal";

const FEATURES = [
  {
    icon: FileSearch,
    title: "Hybrid search",
    body: "Runs semantic vector search and exact keyword matching together so acronyms, numbers, and concepts all surface.",
  },
  {
    icon: ArrowUpDown,
    title: "Reranking",
    body: "Scores retrieved candidate passages in context so only the sharpest evidence reaches the answer model.",
  },
  {
    icon: Quote,
    title: "Source citations",
    body: "Inline markers connect every claim to a document, page or section, chunk number, and highlighted excerpt.",
  },
  {
    icon: History,
    title: "Chat history",
    body: "Revisit past threads anytime with full answers, citations, and retrieval traces intact.",
  },
  {
    icon: FolderCog,
    title: "Document management",
    body: "Track upload and embedding progress live, retry failed extractions, or delete indexed files in one click.",
  },
  {
    icon: Target,
    title: "Scoped questions",
    body: "Search across your entire library or lock a conversation to specific policy or project documents.",
  },
];

export function FeatureGrid() {
  return (
    <section
      id="features"
      className="mx-auto w-full max-w-[1200px] px-8 py-22 lg:py-24"
    >
      <Reveal>
        <p className="mb-3 text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
          Features
        </p>
        <h2 className="mb-12 max-w-2xl font-heading text-[32px] leading-[1.15] font-extrabold tracking-tight text-[var(--ink)] sm:text-[40px]">
          Built to find the right passage, not just any passage
        </h2>
      </Reveal>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <Reveal key={feature.title}>
              <article className="h-full rounded-[24px] border border-[var(--border)] bg-[var(--surface)] p-7 transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-md">
                <div className="mb-5 inline-flex size-11 items-center justify-center rounded-[14px] bg-[var(--accent-tint)] text-[var(--accent-ink)]">
                  <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                </div>
                <h3 className="mb-2 font-heading text-[19px] font-bold text-[var(--ink)]">
                  {feature.title}
                </h3>
                <p className="text-[15px] leading-[1.6] text-[var(--ink-2)]">
                  {feature.body}
                </p>
              </article>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
