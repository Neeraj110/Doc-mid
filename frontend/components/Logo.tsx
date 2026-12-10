import { Layers } from "lucide-react";
import { cn } from "@/lib/cn";

interface LogoProps {
  variant?: "light" | "dark";
  size?: "sm" | "md";
  className?: string;
}

export function Logo({
  variant = "light",
  size = "sm",
  className,
}: LogoProps) {
  const isDarkSurface = variant === "dark";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "inline-flex size-[30px] shrink-0 items-center justify-center rounded-[8px]",
          isDarkSurface
            ? "bg-[var(--accent-on-dark)] text-[var(--brand-dark)]"
            : "bg-[var(--accent)] text-white"
        )}
        aria-hidden="true"
      >
        <Layers className="size-4" strokeWidth={1.8} />
      </span>
      <span
        className={cn(
          "font-heading font-semibold tracking-tight",
          size === "md" ? "text-[22px]" : "text-[20px]",
          isDarkSurface ? "text-white" : "text-[var(--ink)]"
        )}
      >
        DocMind
      </span>
    </span>
  );
}
