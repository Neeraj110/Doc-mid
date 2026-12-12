"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useShellStore } from "@/lib/stores/useShellStore";
import {
  useThemeStore,
  type ColorSchemePreference,
} from "@/lib/stores/useThemeStore";

export function ThemeToggle({ className }: { className?: string }) {
  const toggleTheme = useThemeStore((state) => state.toggleTheme);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      className={cn(
        "size-11 shrink-0 rounded-[10px] text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)]",
        className
      )}
    >
      <span className="theme-show-when-dark items-center justify-center">
        <Sun className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
        <span className="visually-hidden">Switch to light theme</span>
      </span>
      <span className="theme-show-when-light items-center justify-center">
        <Moon className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
        <span className="visually-hidden">Switch to dark theme</span>
      </span>
    </Button>
  );
}

export function CollapsedThemeToggle({ className }: { className?: string }) {
  const sidebarCollapsed = useShellStore((state) => state.sidebarCollapsed);

  if (!sidebarCollapsed) return null;

  return <ThemeToggle className={cn("hidden md:inline-flex", className)} />;
}

export function ThemePreferenceSelector() {
  const preference = useThemeStore((state) => state.preference);
  const systemScheme = useThemeStore((state) => state.systemScheme);
  const initialized = useThemeStore((state) => state.initialized);
  const setPreference = useThemeStore((state) => state.setPreference);

  const options: Array<{
    id: ColorSchemePreference;
    label: string;
    detail: string;
    icon: typeof Sun;
  }> = [
    {
      id: "system",
      label: "System",
      detail: initialized ? `Currently ${systemScheme}` : "Match device",
      icon: Monitor,
    },
    {
      id: "light",
      label: "Light",
      detail: "Always light",
      icon: Sun,
    },
    {
      id: "dark",
      label: "Dark",
      detail: "Always dark",
      icon: Moon,
    },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Color theme preference"
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const checked = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => setPreference(opt.id)}
            className={cn(
              "flex min-h-[56px] items-center gap-3 rounded-[14px] border px-4 py-3 text-left transition-colors",
              checked
                ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent-ink)]"
                : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--bg)]"
            )}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold">
                {opt.label}
              </span>
              <span className="block text-[12px] text-[var(--muted)]">
                {opt.detail}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
