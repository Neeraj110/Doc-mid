import Link from "next/link";
import { MAX_UPLOAD_SIZE_MB } from "@/lib/schemas";
import { HeroDemo } from "./HeroDemo";
import { LandingNav } from "./LandingNav";

export function Hero() {
  return (
    <section className="hero-grid-bg text-white">
      <LandingNav />

      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 items-center gap-12 px-8 pt-10 pb-22 lg:grid-cols-[1.05fr_0.95fr] lg:pt-14 lg:pb-24">
        <div className="space-y-6">
          <div className="hero-stagger hero-stagger-1 inline-flex h-[34px] items-center gap-2.5 rounded-full border border-[var(--line-dark)] bg-[var(--ink-soft)] px-3.5 text-[13px] font-medium text-[#C5CCDD]">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="hero-dot-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent-on-dark)] opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-[var(--accent-on-dark)]" />
            </span>
            <span>Document Q&amp;A with citations</span>
          </div>

          <h1 className="hero-stagger hero-stagger-2 font-heading text-[40px] leading-[1.05] font-extrabold tracking-[-0.02em] text-white sm:text-[52px] lg:text-[60px]">
            Ask your documents.
            <br />
            Verify every answer.
          </h1>

          <p className="hero-stagger hero-stagger-3 max-w-xl text-[18px] leading-[1.6] text-[var(--text-on-dark)]">
            DocMind reads your PDFs, Word files and notes, finds the exact
            passages that matter, and answers with citations you can check.
          </p>

          <div className="hero-stagger hero-stagger-4 flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/login"
              className="inline-flex h-12 items-center justify-center rounded-full bg-[var(--accent)] px-7 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Get started
            </Link>
            <a
              href="#how"
              className="inline-flex h-12 items-center justify-center rounded-full border border-[#3A4766] px-7 text-[15px] font-semibold text-white transition-colors hover:border-[#5D6E97]"
            >
              See how it works
            </a>
          </div>

          <p className="hero-stagger hero-stagger-5 text-[13px] text-[#8D99B4]">
            Supports PDF, DOCX and TXT files up to {MAX_UPLOAD_SIZE_MB} MB each.
          </p>
        </div>

        <HeroDemo />
      </div>

      {/* Smooth curved transition into light canvas */}
      <div className="overflow-hidden leading-none" aria-hidden="true">
        <svg
          viewBox="0 0 1440 56"
          fill="none"
          preserveAspectRatio="none"
          className="block h-9 w-full sm:h-14"
        >
          <path
            d="M0 0C360 56 1080 56 1440 0V56H0V0Z"
            fill="var(--bg)"
          />
        </svg>
      </div>
    </section>
  );
}
