import Link from "next/link";
import { Logo } from "@/components/Logo";

export function Footer() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start justify-between gap-6 px-8 py-10 sm:flex-row sm:items-center">
        <Logo variant="light" size="sm" />

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-6 text-[14px] text-[var(--muted)]"
        >
          <a
            href="#how"
            className="inline-flex min-h-[44px] items-center hover:text-[var(--ink)]"
          >
            How it works
          </a>
          <a
            href="#features"
            className="inline-flex min-h-[44px] items-center hover:text-[var(--ink)]"
          >
            Features
          </a>
          <a
            href="#faq"
            className="inline-flex min-h-[44px] items-center hover:text-[var(--ink)]"
          >
            FAQ
          </a>
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center hover:text-[var(--ink)]"
          >
            Sign in
          </Link>
        </nav>

        <p className="text-[13px] text-[var(--muted)]">© 2026 DocMind</p>
      </div>
    </footer>
  );
}
