"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Menu, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useShell } from "@/components/shell/ShellContext";
import { SidebarExpandButton } from "@/components/shell/SidebarToggle";
import { CollapsedThemeToggle, ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { submitMessageFeedback } from "@/lib/api/chats";
import type { Citation, Message } from "@/lib/api/types";
import { useChatMessages, useChats } from "@/lib/hooks/useChat";
import { useDocuments } from "@/lib/hooks/useDocuments";
import { useStreamAnswer } from "@/lib/hooks/useStreamAnswer";
import { useChatUiStore } from "@/lib/stores/useChatUiStore";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";
import { ScopeDialog } from "./ScopeSelect";
import { SourcesPanel } from "./SourcesPanel";

// Stores a prompt typed on `/chat` before redirecting into `/chat/[newId]`.
const pendingPromptMap = new Map<
  string,
  { question: string; documentIds?: string[] }
>();

export function ChatWorkspace({ chatId }: { chatId?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { openMobileNav } = useShell();

  const { chats, createChatMutation } = useChats();
  const { documents } = useDocuments();
  const readyDocs = documents.filter((d) => d.status === "ready");

  const activeChat = chats.find((c) => c.id === chatId);
  const { data: messages = [] } = useChatMessages(chatId);
  const effectiveChatId = chatId || "draft";

  const {
    streaming,
    assistantMessageId,
    citations: liveCitations,
    trace: liveTrace,
    error: streamError,
    completionAnnouncement,
    sendQuestion,
    stopStreaming,
  } = useStreamAnswer(effectiveChatId);

  const {
    scopeMode,
    selectedDocIds,
    scopeDialogOpen,
    activeCitationIndex,
    panelCitationsOverride,
    panelTraceOverride,
    sourcesSheetOpen,
    setScopeMode,
    setSelectedDocIds,
    setScopeDialogOpen,
    setActiveCitationIndex,
    setPanelCitationsOverride,
    setPanelTraceOverride,
    setSourcesSheetOpen,
    resetForNewQuestion,
  } = useChatUiStore();

  const sentPendingRef = useRef(false);

  useEffect(() => {
    if (!chatId || sentPendingRef.current) return;
    const pending = pendingPromptMap.get(chatId);
    if (pending) {
      pendingPromptMap.delete(chatId);
      sentPendingRef.current = true;
      void queryClient
        .cancelQueries({ queryKey: ["messages", chatId] })
        .then(() => sendQuestion(pending.question, pending.documentIds));
    }
  }, [chatId, queryClient, sendQuestion]);

  useEffect(() => {
    if (streamError) {
      toast.add({
        title: "Failed to answer",
        description: streamError,
        type: "error",
      });
    }
  }, [streamError]);

  const latestAssistantWithCitations = [...messages]
    .reverse()
    .find((m) => m.role === "assistant" && (m.citations?.length ?? 0) > 0);

  const panelCitations =
    streaming && liveCitations.length > 0
      ? liveCitations
      : panelCitationsOverride ??
        latestAssistantWithCitations?.citations ??
        [];

  const panelTrace =
    streaming && liveTrace.length > 0
      ? liveTrace
      : panelTraceOverride ?? latestAssistantWithCitations?.trace?.steps;

  const scopedDocIds =
    scopeMode === "custom" && selectedDocIds.length > 0
      ? selectedDocIds
      : undefined;

  const searchingCount =
    scopeMode === "custom" && selectedDocIds.length > 0
      ? selectedDocIds.length
      : readyDocs.length;

  const scopeTriggerLabel =
    scopeMode === "custom" && selectedDocIds.length > 0
      ? `Scope: ${selectedDocIds.length} document${selectedDocIds.length === 1 ? "" : "s"}`
      : `Scope: ${readyDocs.length} document${readyDocs.length === 1 ? "" : "s"}`;

  async function handleSend(question: string) {
    resetForNewQuestion();

    if (!chatId) {
      const created = await createChatMutation.mutateAsync();
      pendingPromptMap.set(created.id, {
        question,
        documentIds: scopedDocIds,
      });
      router.push(`/chat/${created.id}`);
      return;
    }

    await sendQuestion(question, scopedDocIds);
  }

  function handleRegenerate(assistantIndex: number) {
    const previousUserMsg = [...messages.slice(0, assistantIndex)]
      .reverse()
      .find((m) => m.role === "user");
    if (previousUserMsg) {
      void handleSend(previousUserMsg.content);
    }
  }

  async function handleFeedback(messageId: string, value: "up" | "down") {
    if (!chatId) return;
    const currentMsg = messages.find((m) => m.id === messageId);
    const nextRating = currentMsg?.feedback === value ? null : value;

    queryClient.setQueryData<Message[]>(["messages", chatId], (prev = []) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, feedback: nextRating } : m
      )
    );

    try {
      await submitMessageFeedback(chatId, messageId, nextRating);
      toast.add({
        title:
          nextRating === "up"
            ? "Marked helpful"
            : nextRating === "down"
              ? "Feedback recorded"
              : "Feedback cleared",
        type: "info",
      });
    } catch {
      queryClient.setQueryData<Message[]>(["messages", chatId], (prev = []) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, feedback: currentMsg?.feedback ?? null }
            : m
        )
      );
      toast.add({ title: "Could not save feedback", type: "error" });
    }
  }

  function handleSelectCitation(
    index: number,
    messageCitations?: Citation[]
  ) {
    if (messageCitations && messageCitations.length > 0) {
      setPanelCitationsOverride(messageCitations);
    }
    setActiveCitationIndex(index);

    if (typeof window !== "undefined" && window.innerWidth < 1100) {
      setSourcesSheetOpen(true);
    }
  }

  async function handleMobileNewChat() {
    const created = await createChatMutation.mutateAsync();
    router.push(`/chat/${created.id}`);
  }

  return (
    <div className="flex h-dvh max-h-dvh min-h-0 w-full overflow-hidden">
      {/* Main chat column */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--bg)]">
        {/* Mobile header (< 768px) */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 md:hidden">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Open navigation menu"
            onClick={openMobileNav}
            className="size-11 shrink-0 rounded-[10px]"
          >
            <Menu className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </Button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-[16px] font-semibold text-[var(--ink)]">
              {activeChat?.title || "New chat"}
            </h1>
            <p className="truncate text-[12px] text-[var(--muted)]">
              {searchingCount} of {readyDocs.length} documents
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="New chat"
              onClick={handleMobileNewChat}
              className="size-11 shrink-0 rounded-[10px]"
            >
              <Plus className="size-5" strokeWidth={1.8} aria-hidden="true" />
            </Button>
          </div>
        </header>

        {/* Desktop / tablet header (>= 768px) */}
        <header className="hidden shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-8 py-4 md:flex">
          <div className="flex min-w-0 items-center gap-3">
            <SidebarExpandButton />
            <CollapsedThemeToggle />
            <div className="min-w-0">
              <h1 className="truncate font-heading text-[20px] font-semibold text-[var(--ink)]">
                {activeChat?.title || "New chat"}
              </h1>
              <p className="text-[13px] text-[var(--muted)]">
                Searching {searchingCount} of {readyDocs.length} documents
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden h-8 items-center gap-1.5 rounded-full bg-[var(--accent-tint)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] lg:inline-flex">
              <span
                className="size-1.5 rounded-full bg-[var(--accent)]"
                aria-hidden="true"
              />
              Hybrid search
            </span>
            <span className="hidden h-8 items-center gap-1.5 rounded-full bg-[var(--accent-tint)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] lg:inline-flex">
              <span
                className="size-1.5 rounded-full bg-[var(--accent)]"
                aria-hidden="true"
              />
              Reranking on
            </span>

            <ScopeDialog
              open={scopeDialogOpen}
              onOpenChange={setScopeDialogOpen}
              readyDocs={readyDocs}
              selectedDocIds={selectedDocIds}
              triggerLabel={scopeTriggerLabel}
              onSaveSelection={(ids) => {
                setSelectedDocIds(ids);
                setScopeMode(
                  ids.length > 0 && ids.length < readyDocs.length
                    ? "custom"
                    : "all"
                );
              }}
            />

            <Button
              type="button"
              variant="outline"
              onClick={() => setSourcesSheetOpen(true)}
              className="h-[44px] rounded-[10px] border-[var(--border-strong)] px-3.5 text-[13px] font-semibold min-[1100px]:hidden"
            >
              Sources ({panelCitations.length})
            </Button>
          </div>
        </header>

        <MessageList
          messages={messages}
          streaming={streaming}
          streamingMessageId={assistantMessageId}
          readyDocCount={readyDocs.length}
          completionAnnouncement={completionAnnouncement}
          onSuggestedQuestion={(q) => void handleSend(q)}
          onRegenerate={handleRegenerate}
          onFeedback={handleFeedback}
          onSelectCitation={handleSelectCitation}
          onOpenSourcesSheet={(cites, trace) => {
            if (cites) setPanelCitationsOverride(cites);
            if (trace?.steps) setPanelTraceOverride(trace.steps);
            setSourcesSheetOpen(true);
          }}
        />

        <Composer
          onSend={handleSend}
          onStop={stopStreaming}
          streaming={streaming}
          scopeMode={scopeMode}
          selectedCount={selectedDocIds.length}
          totalReadyCount={readyDocs.length}
          onScopeModeChange={(mode) => {
            setScopeMode(mode);
            if (mode === "all") {
              setSelectedDocIds([]);
            }
          }}
          onOpenScopeDialog={() => setScopeDialogOpen(true)}
        />
      </div>

      {/* Desktop Right Sources panel (>= 1100px) */}
      <aside
        aria-label="Sources and retrieval trace"
        className="hidden h-full min-h-0 w-[340px] shrink-0 overflow-hidden border-l border-[var(--border)] bg-[var(--surface)] min-[1100px]:flex min-[1100px]:flex-col xl:w-[380px]"
      >
        <SourcesPanel
          citations={panelCitations}
          traceSteps={panelTrace}
          activeCitationIndex={activeCitationIndex}
        />
      </aside>

      {/* Mobile / Tablet Sources Sheet (< 1100px) */}
      <Sheet open={sourcesSheetOpen} onOpenChange={setSourcesSheetOpen}>
        <SheetContent
          side="bottom"
          className="h-[78vh] rounded-t-[24px] p-0 sm:max-w-none"
        >
          <SheetTitle className="sr-only">Sources and retrieval trace</SheetTitle>
          <SourcesPanel
            citations={panelCitations}
            traceSteps={panelTrace}
            activeCitationIndex={activeCitationIndex}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
