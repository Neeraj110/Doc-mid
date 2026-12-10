"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useShellStore } from "@/lib/stores/useShellStore";

export function SidebarCollapseButton({ className }: { className?: string }) {
  const toggleSidebar = useShellStore((state) => state.toggleSidebar);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Collapse sidebar"
      title="Collapse sidebar"
      onClick={toggleSidebar}
      className={cn(
        "hidden size-10 shrink-0 rounded-[10px] text-[var(--muted)] hover:bg-[var(--track)] hover:text-[var(--ink)] md:inline-flex",
        className
      )}
    >
      <PanelLeftClose className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
    </Button>
  );
}

export function SidebarExpandButton({ className }: { className?: string }) {
  const sidebarCollapsed = useShellStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useShellStore((state) => state.toggleSidebar);

  if (!sidebarCollapsed) return null;

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      aria-label="Expand sidebar"
      title="Expand sidebar"
      onClick={toggleSidebar}
      className={cn(
        "hidden size-10 shrink-0 rounded-[10px] border-[var(--border-strong)] bg-[var(--surface)] text-[var(--muted)] hover:border-[var(--border-input)] hover:bg-[var(--track)] hover:text-[var(--ink)] md:inline-flex",
        className
      )}
    >
      <PanelLeftOpen className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
    </Button>
  );
}
