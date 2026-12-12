"use client";

import {
  FileText,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Shield,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import type { User } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { useChats } from "@/lib/hooks/useChat";
import { ChatHistoryList } from "./ChatHistoryList";
import { SidebarCollapseButton } from "./SidebarToggle";
import { UserMenu } from "./UserMenu";

interface SidebarProps {
  user: User | null;
  onNavigate?: () => void;
  collapsible?: boolean;
}

function SidebarNavLinks({
  pathname = "",
  userRole,
  onNavigate,
}: {
  pathname?: string;
  userRole?: User["role"];
  onNavigate?: () => void;
}) {
  const isDocumentsPage = pathname.startsWith("/documents");
  const isSettingsPage = pathname.startsWith("/settings");
  const isAdminPage = pathname.startsWith("/admin");
  const showChatNavLink = isDocumentsPage || isSettingsPage || isAdminPage;

  return (
    <nav aria-label="Workspace navigation" className="space-y-1">
      {showChatNavLink && (
        <Link
          href="/chat"
          onClick={onNavigate}
          className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-3 text-[14px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg)]"
        >
          <MessageSquare
            className="size-4 shrink-0 text-[var(--muted)]"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <span>Chat</span>
        </Link>
      )}

      {userRole === "admin" && (
        <Link
          href="/admin"
          onClick={onNavigate}
          aria-current={isAdminPage ? "page" : undefined}
          className={cn(
            "flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-3 text-[14px] transition-colors",
            isAdminPage
              ? "bg-[var(--accent-tint)] font-semibold text-[var(--accent-ink)]"
              : "font-medium text-[var(--ink)] hover:bg-[var(--bg)]"
          )}
        >
          <Shield
            className={cn(
              "size-4 shrink-0",
              isAdminPage ? "text-[var(--accent-ink)]" : "text-[var(--muted)]"
            )}
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <span>Admin</span>
        </Link>
      )}

      <Link
        href="/documents"
        onClick={onNavigate}
        aria-current={isDocumentsPage ? "page" : undefined}
        className={cn(
          "flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-3 text-[14px] transition-colors",
          isDocumentsPage
            ? "bg-[var(--accent-tint)] font-semibold text-[var(--accent-ink)]"
            : "font-medium text-[var(--ink)] hover:bg-[var(--bg)]"
        )}
      >
        <FileText
          className={cn(
            "size-4 shrink-0",
            isDocumentsPage ? "text-[var(--accent-ink)]" : "text-[var(--muted)]"
          )}
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <span>Documents</span>
      </Link>

      <Link
        href="/settings"
        onClick={onNavigate}
        aria-current={isSettingsPage ? "page" : undefined}
        className={cn(
          "flex min-h-[44px] items-center gap-2.5 rounded-[10px] px-3 text-[14px] transition-colors",
          isSettingsPage
            ? "bg-[var(--accent-tint)] font-semibold text-[var(--accent-ink)]"
            : "font-medium text-[var(--ink)] hover:bg-[var(--bg)]"
        )}
      >
        <Settings
          className={cn(
            "size-4 shrink-0",
            isSettingsPage ? "text-[var(--accent-ink)]" : "text-[var(--muted)]"
          )}
          strokeWidth={1.8}
          aria-hidden="true"
        />
        <span>Settings</span>
      </Link>
    </nav>
  );
}

function SidebarBottomNav({
  userRole,
  onNavigate,
}: {
  userRole?: User["role"];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <SidebarNavLinks
      pathname={pathname}
      userRole={userRole}
      onNavigate={onNavigate}
    />
  );
}

export function Sidebar({
  user,
  onNavigate,
  collapsible = false,
}: SidebarProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const { createChatMutation } = useChats();

  async function handleNewChat() {
    try {
      const created = await createChatMutation.mutateAsync();
      onNavigate?.();
      router.push(`/chat/${created.id}`);
    } catch {
      onNavigate?.();
      router.push("/chat");
    }
  }

  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      {/* Top logo + theme toggle + New chat + Search */}
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/chat"
            onClick={onNavigate}
            className="inline-flex min-h-[44px] items-center rounded-[10px] px-1"
          >
            <Logo variant="light" size="sm" />
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            {collapsible && <SidebarCollapseButton />}
          </div>
        </div>

        <Button
          type="button"
          onClick={handleNewChat}
          disabled={createChatMutation.isPending}
          className="h-[44px] w-full justify-center gap-2 rounded-full bg-[var(--accent)] text-[14px] font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="size-4" strokeWidth={1.8} aria-hidden="true" />
          New chat
        </Button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[var(--muted)]"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search chats"
            placeholder="Search chats"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-[44px] w-full rounded-full border border-[var(--border-strong)] bg-[var(--surface)] pr-3.5 pl-10 text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
        </div>
      </div>

      {/* Recent chat list */}
      <div className="flex-1 overflow-y-auto px-3 pb-3">
        <p className="px-2 pb-2 text-[12px] font-semibold tracking-[0.06em] text-[var(--muted)] uppercase">
          Recent
        </p>
        <Suspense
          fallback={
            <div className="space-y-2 px-2 py-1" aria-hidden="true">
              <div className="h-9 rounded-[10px] bg-[var(--track)]" />
              <div className="h-9 rounded-[10px] bg-[var(--track)]" />
            </div>
          }
        >
          <ChatHistoryList searchQuery={searchQuery} onNavigate={onNavigate} />
        </Suspense>
      </div>

      {/* Bottom navigation + User row */}
      <div className="space-y-2 border-t border-[var(--border)] p-3">
        <Suspense
          fallback={
            <SidebarNavLinks userRole={user?.role} onNavigate={onNavigate} />
          }
        >
          <SidebarBottomNav userRole={user?.role} onNavigate={onNavigate} />
        </Suspense>

        <div className="pt-1">
          <UserMenu user={user} />
        </div>
      </div>
    </div>
  );
}
