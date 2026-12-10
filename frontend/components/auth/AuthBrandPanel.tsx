import Link from "next/link";
import { Logo } from "@/components/Logo";

const STEPS = [
  { num: "1", label: "Upload" },
  { num: "2", label: "Process" },
  { num: "3", label: "Ask" },
  { num: "4", label: "Verify sources" },
];

export function AuthBrandPanel() {
  return (
    <aside className="flex flex-col justify-between gap-8 rounded-b-[28px] bg-[var(--brand-dark)] p-7 text-white lg:rounded-r-[36px] lg:rounded-bl-none lg:p-14">
      <div>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center rounded-[10px]"
        >
          <Logo variant="dark" size="md" />
        </Link>
      </div>

      <div className="max-w-lg space-y-5">
        <h1 className="font-heading text-[32px] leading-[1.15] font-semibold tracking-tight text-white lg:text-[44px]">
          Ask your documents.
          <br />
          Get answers with sources.
        </h1>
        <p className="text-[16px] leading-[1.6] text-[#C9CCD3]">
          Upload PDF, DOCX and TXT files, then ask questions in plain language.
          Every answer points back to the exact passage it came from.
        </p>
      </div>

      <ul className="flex flex-wrap gap-2.5" aria-label="Workflow overview">
        {STEPS.map((step) => (
          <li
            key={step.num}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#3A3F49] px-3.5 text-[13px] text-white"
          >
            <span className="font-bold text-[var(--accent-on-dark)]">
              {step.num}
            </span>
            <span>{step.label}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
