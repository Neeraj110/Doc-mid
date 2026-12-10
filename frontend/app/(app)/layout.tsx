"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { MobileNav } from "@/components/shell/MobileNav";
import { ShellProvider } from "@/components/shell/ShellContext";
import { Sidebar } from "@/components/shell/Sidebar";
import { cn } from "@/lib/cn";
import { useAuth } from "@/lib/hooks/useAuth";
import { useShellStore } from "@/lib/stores/useShellStore";

export default function AppLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user, isLoading, isError } = useAuth(true);
  const sidebarCollapsed = useShellStore((state) => state.sidebarCollapsed);

  useEffect(() => {
    if (!isLoading && (isError || !user)) {
      router.replace("/login");
    }
  }, [isError, isLoading, router, user]);

  useEffect(() => {
    function handleUnauthorized() {
      router.replace("/login");
    }
    window.addEventListener("docmind:unauthorized", handleUnauthorized);
    return () =>
      window.removeEventListener("docmind:unauthorized", handleUnauthorized);
  }, [router]);

  const isCheckingAuth = isLoading || !user;

  return (
    <ShellProvider>
      <div className="relative min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
        <div
          inert={isCheckingAuth}
          aria-hidden={isCheckingAuth || undefined}
          className="flex min-h-dvh"
        >
          <aside
            inert={isCheckingAuth || sidebarCollapsed}
            aria-hidden={isCheckingAuth || sidebarCollapsed || undefined}
            className={cn(
              "hidden shrink-0 overflow-hidden bg-[var(--surface)] transition-[width,border-color] duration-200 ease-out motion-reduce:transition-none md:sticky md:top-0 md:flex md:h-dvh md:flex-col",
              sidebarCollapsed
                ? "md:w-0 md:border-r-0"
                : "md:w-[280px] md:border-r md:border-[var(--border)]"
            )}
          >
            <div className="h-full w-[280px]">
              <Sidebar user={user} collapsible />
            </div>
          </aside>

          <MobileNav user={user} />

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
        </div>

        {isCheckingAuth && (
          <div
            role="status"
            aria-label="Checking session"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg)] p-6"
          >
            <div className="flex items-center gap-3 text-[14px] text-[var(--muted)]">
              <span className="size-4 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
              <span>Loading workspace...</span>
            </div>
          </div>
        )}
      </div>
    </ShellProvider>
  );
}
