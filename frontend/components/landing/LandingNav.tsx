import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export function LandingNav() {
  return (
    <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between gap-4 px-8 py-6">
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center rounded-[10px]"
      >
        <Logo variant="dark" size="sm" />
      </Link>

      <nav
        aria-label="Primary navigation"
        className="hidden items-center gap-7 md:flex"
      >
        <a
          href="#how"
          className="inline-flex min-h-[44px] items-center rounded-[8px] px-1 text-[14px] font-medium text-[#C5CCDD] transition-colors hover:text-white"
        >
          How it works
        </a>
        <a
          href="#features"
          className="inline-flex min-h-[44px] items-center rounded-[8px] px-1 text-[14px] font-medium text-[#C5CCDD] transition-colors hover:text-white"
        >
          Features
        </a>
        <a
          href="#faq"
          className="inline-flex min-h-[44px] items-center rounded-[8px] px-1 text-[14px] font-medium text-[#C5CCDD] transition-colors hover:text-white"
        >
          FAQ
        </a>
      </nav>

      <div className="flex items-center gap-3">
        <ThemeToggle className="text-[#C5CCDD] hover:bg-white/10 hover:text-white" />
        <Link
          href="/login"
          className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[14px] font-medium text-[#C5CCDD] transition-colors hover:text-white"
        >
          Sign in
        </Link>
        <Link
          href="/login"
          className="inline-flex h-[44px] items-center rounded-full bg-[var(--accent)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
        >
          Get started
        </Link>
      </div>
    </header>
  );
}
