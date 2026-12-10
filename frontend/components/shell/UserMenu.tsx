"use client";

import { ChevronsUpDown, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { User } from "@/lib/api/types";
import { useAuth } from "@/lib/hooks/useAuth";

export function UserMenu({ user }: { user: User | null }) {
  const { logout } = useAuth(false);

  if (!user) {
    return (
      <div
        aria-hidden="true"
        className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5"
      >
        <span className="inline-flex size-8 shrink-0 rounded-full bg-[var(--track)]" />
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="block h-3 w-24 rounded bg-[var(--track)]" />
          <span className="block h-2.5 w-32 rounded bg-[var(--track)]" />
        </span>
      </div>
    );
  }

  const initial = (user.name?.trim()[0] || user.email[0] || "U").toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${user.name}`}
        className="flex min-h-[44px] w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg)]"
      >
        <span
          aria-hidden="true"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-tint)] text-[13px] font-semibold text-[var(--accent-ink)]"
        >
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-[var(--ink)]">
            {user.name}
          </span>
          <span className="block truncate text-[12px] text-[var(--muted)]">
            {user.email}
          </span>
        </span>
        <ChevronsUpDown
          className="size-4 shrink-0 text-[var(--muted)]"
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="min-w-52 rounded-[12px]">
        <DropdownMenuItem
          variant="destructive"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          <LogOut className="size-4" strokeWidth={1.8} aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
