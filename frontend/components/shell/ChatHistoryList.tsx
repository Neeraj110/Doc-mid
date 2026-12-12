"use client";

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import type { ChatSummary } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { useChats } from "@/lib/hooks/useChat";
import { renameChatSchema } from "@/lib/schemas";

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 2) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

interface ChatHistoryListProps {
  searchQuery: string;
  onNavigate?: () => void;
}

export function ChatHistoryList({
  searchQuery,
  onNavigate,
}: ChatHistoryListProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { chats, isLoading, renameChatMutation, deleteChatMutation } =
    useChats();

  const [renamingChat, setRenamingChat] = useState<ChatSummary | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [deletingChat, setDeletingChat] = useState<ChatSummary | null>(null);

  const filteredChats = chats.filter((chat) =>
    chat.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  async function handleRenameSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!renamingChat) return;

    const parsed = renameChatSchema.safeParse({ title: renameTitle });
    if (!parsed.success) {
      setRenameError(parsed.error.issues[0]?.message || "Invalid title");
      return;
    }

    try {
      await renameChatMutation.mutateAsync({
        id: renamingChat.id,
        title: parsed.data.title,
      });
      toast.add({ title: "Chat renamed", type: "success" });
      setRenamingChat(null);
      setRenameError(null);
    } catch {
      setRenameError("Could not rename chat. Please try again.");
    }
  }

  async function handleConfirmDelete() {
    if (!deletingChat) return;
    const targetId = deletingChat.id;
    try {
      await deleteChatMutation.mutateAsync(targetId);
      toast.add({ title: "Chat deleted", type: "success" });
      setDeletingChat(null);
      if (pathname === `/chat/${targetId}`) {
        router.push("/chat");
      }
    } catch {
      toast.add({ title: "Failed to delete chat", type: "error" });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-2 px-1" aria-busy="true" aria-label="Loading chats">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-14 animate-pulse rounded-[10px] bg-[var(--track)]"
          />
        ))}
      </div>
    );
  }

  if (filteredChats.length === 0) {
    return (
      <p className="px-2 py-4 text-[13px] text-[var(--muted)]">
        {searchQuery.trim() ? "No matching chats." : "No conversations yet."}
      </p>
    );
  }

  return (
    <>
      <ul className="space-y-1">
        {filteredChats.map((chat) => {
          const href = `/chat/${chat.id}`;
          const isActive = pathname === href;

          return (
            <li
              key={chat.id}
              className={cn(
                "group relative flex items-center rounded-[14px] transition-colors",
                isActive
                  ? "bg-[var(--accent-tint)]"
                  : "hover:bg-[var(--bg)]"
              )}
            >
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className="min-w-0 flex-1 rounded-[10px] px-3 py-2.5 pr-11"
              >
                <span
                  className={cn(
                    "block truncate text-[14px]",
                    isActive
                      ? "font-semibold text-[var(--accent-ink)]"
                      : "font-medium text-[var(--ink)]"
                  )}
                >
                  {chat.title}
                </span>
                <span className="block text-[12px] text-[var(--muted)]">
                  {formatRelativeTime(chat.updatedAt)}
                </span>
              </Link>

              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Chat options for ${chat.title}`}
                  className="absolute right-1 inline-flex size-10 items-center justify-center rounded-[8px] text-[var(--muted)] opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 hover:text-[var(--ink)] focus-visible:opacity-100 data-popup-open:opacity-100"
                >
                  <MoreHorizontal
                    className="size-4"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-40 rounded-[12px]">
                  <DropdownMenuItem
                    onClick={() => {
                      setRenamingChat(chat);
                      setRenameTitle(chat.title);
                      setRenameError(null);
                    }}
                  >
                    <Pencil className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeletingChat(chat)}
                  >
                    <Trash2 className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ul>

      {/* Rename chat Dialog */}
      <Dialog
        open={Boolean(renamingChat)}
        onOpenChange={(open) => {
          if (!open) setRenamingChat(null);
        }}
      >
        <DialogContent className="rounded-[16px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-[18px] font-semibold">
              Rename chat
            </DialogTitle>
            <DialogDescription>
              Choose a descriptive title for this conversation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="rename-chat-input"
                className="mb-1.5 block text-[14px] font-medium text-[var(--ink)]"
              >
                Title
              </label>
              <input
                id="rename-chat-input"
                type="text"
                value={renameTitle}
                onChange={(e) => {
                  setRenameTitle(e.target.value);
                  setRenameError(null);
                }}
                className="h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-[14px] text-[var(--ink)]"
                autoFocus
              />
              {renameError && (
                <p className="mt-1.5 text-[13px] text-[var(--err-fg)]">
                  {renameError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-[10px] border-[var(--border-strong)]"
                onClick={() => setRenamingChat(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={renameChatMutation.isPending}
                className="h-11 rounded-[10px] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]"
              >
                Save title
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete chat confirm Dialog */}
      <Dialog
        open={Boolean(deletingChat)}
        onOpenChange={(open) => {
          if (!open) setDeletingChat(null);
        }}
      >
        <DialogContent className="rounded-[16px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-[18px] font-semibold">
              Delete chat?
            </DialogTitle>
            <DialogDescription>
              This permanently removes &ldquo;{deletingChat?.title}&rdquo; and
              its message history.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-[10px] border-[var(--border-strong)]"
              onClick={() => setDeletingChat(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={deleteChatMutation.isPending}
              onClick={handleConfirmDelete}
              className="h-11 rounded-[10px] bg-[var(--err-solid)] text-white hover:opacity-90"
            >
              Delete chat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
