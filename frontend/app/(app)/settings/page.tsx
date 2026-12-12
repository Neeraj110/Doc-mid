"use client";

import { Menu } from "lucide-react";
import {
  CollapsedThemeToggle,
  ThemePreferenceSelector,
  ThemeToggle,
} from "@/components/ThemeToggle";
import { useShell } from "@/components/shell/ShellContext";
import { SidebarExpandButton } from "@/components/shell/SidebarToggle";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/hooks/useAuth";

export default function SettingsPage() {
  const { openMobileNav } = useShell();
  const { user, logout } = useAuth(true);

  return (
    <main className="flex-1">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 md:hidden">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Open navigation menu"
            onClick={openMobileNav}
            className="size-11 rounded-[10px]"
          >
            <Menu className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </Button>
          <h1 className="font-heading text-[18px] font-semibold">Settings</h1>
        </div>
        <ThemeToggle />
      </header>

      <div className="mx-auto max-w-3xl space-y-6 p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <SidebarExpandButton className="mt-0.5" />
          <CollapsedThemeToggle className="mt-0.5" />
          <div>
            <h1 className="font-heading text-[28px] font-semibold text-[var(--ink)]">
              Settings
            </h1>
            <p className="mt-1 text-[14px] text-[var(--muted)]">
              Manage your DocMind workspace account and retrieval preferences.
            </p>
          </div>
        </div>

        <section className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="font-heading text-[18px] font-semibold text-[var(--ink)]">
            Account
          </h2>
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
                Name
              </dt>
              <dd className="mt-1 text-[15px] font-medium text-[var(--ink)]">
                {user?.name}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
                Email
              </dt>
              <dd className="mt-1 text-[15px] font-medium text-[var(--ink)]">
                {user?.email}
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <Button
              type="button"
              variant="outline"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              className="h-11 rounded-[10px] border-[var(--border-strong)] px-4 text-[14px] font-semibold"
            >
              Sign out
            </Button>
          </div>
        </section>

        <section className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-6">
          <h2 className="font-heading text-[18px] font-semibold text-[var(--ink)]">
            Appearance
          </h2>
          <p className="mt-1 mb-4 text-[13px] text-[var(--muted)]">
            Follow your device theme or pin DocMind to light or dark mode.
          </p>
          <ThemePreferenceSelector />
        </section>
      </div>
    </main>
  );
}
