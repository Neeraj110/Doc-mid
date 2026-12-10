import Link from "next/link";
import { Reveal } from "./Reveal";

export function CtaBand() {
  return (
    <section className="mx-auto w-full max-w-[1200px] px-8 pb-22 lg:pb-24">
      <Reveal>
        <div className="rounded-[32px] bg-[var(--accent)] px-8 py-16 text-center text-white">
          <h2 className="font-heading text-[30px] leading-[1.15] font-extrabold tracking-tight sm:text-[38px]">
            Ready to ask your documents?
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-[16px] text-white/90">
            Upload your files and get verifiable, source-backed answers in
            minutes.
          </p>
          <div className="mt-7">
            <Link
              href="/login"
              className="inline-flex h-12 items-center justify-center rounded-full bg-[var(--surface)] px-7 text-[15px] font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--bg)]"
            >
              Get started
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
