"use client";

import { Paperclip, SendHorizontal, Square } from "lucide-react";
import { useRef, useState } from "react";
import { UploadDropzone } from "@/components/documents/UploadDropzone";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { useDocuments } from "@/lib/hooks/useDocuments";
import { ScopeSelect } from "./ScopeSelect";

interface ComposerProps {
  onSend: (question: string) => void | Promise<void>;
  onStop: () => void;
  streaming: boolean;
  scopeMode: "all" | "custom";
  selectedCount: number;
  totalReadyCount: number;
  onScopeModeChange: (mode: "all" | "custom") => void;
  onOpenScopeDialog: () => void;
  disabled?: boolean;
}

export function Composer({
  onSend,
  onStop,
  streaming,
  scopeMode,
  selectedCount,
  totalReadyCount,
  onScopeModeChange,
  onOpenScopeDialog,
  disabled = false,
}: ComposerProps) {
  const [question, setQuestion] = useState("");
  const [attachOpen, setAttachOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { uploadMutation } = useDocuments();

  function resizeTextarea(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  function submitCurrent() {
    const trimmed = question.trim();
    if (!trimmed || streaming || disabled) return;
    setQuestion("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    void onSend(trimmed);
  }

  return (
    <div className="shrink-0 border-t border-[var(--border)]/60 bg-[var(--bg)] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:pb-5">
      <div className="mx-auto max-w-[760px]">
        <div className="rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 pt-3.5 pb-2.5 shadow-xs">
          <label htmlFor="chat-composer-input" className="visually-hidden">
            Ask a question about your documents
          </label>
          <textarea
            ref={textareaRef}
            id="chat-composer-input"
            rows={2}
            value={question}
            disabled={disabled}
            placeholder="Ask anything about your documents…"
            onChange={(e) => {
              setQuestion(e.target.value);
              resizeTextarea(e.target);
            }}
            onKeyDown={(e) => {
              // IME-safe Enter submission per form guidance
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                submitCurrent();
              }
            }}
            className="max-h-40 w-full resize-none border-0 bg-transparent px-1 text-[15px] leading-[1.55] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
          />

          <div className="mt-2 flex items-center gap-2">
            <Dialog open={attachOpen} onOpenChange={setAttachOpen}>
              <DialogTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Attach and upload documents"
                    className="size-11 rounded-[10px] text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)]"
                  />
                }
              >
                <Paperclip className="size-4" strokeWidth={1.8} aria-hidden="true" />
              </DialogTrigger>
              <DialogContent className="rounded-[16px] sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="font-heading text-[18px] font-semibold">
                    Upload documents
                  </DialogTitle>
                  <DialogDescription>
                    Add PDF, DOCX, CSV, or TXT files to your knowledge library.
                  </DialogDescription>
                </DialogHeader>
                <UploadDropzone
                  disabled={uploadMutation.isPending}
                  onFiles={async (files) => {
                    try {
                      await uploadMutation.mutateAsync(files);
                      toast.add({
                        title: `${files.length} file${files.length > 1 ? "s" : ""} uploaded`,
                        description: "Processing has started.",
                        type: "success",
                      });
                      setAttachOpen(false);
                    } catch (error) {
                      toast.add({
                        title: "Upload failed",
                        description:
                          error instanceof Error
                            ? error.message
                            : "Could not upload files.",
                        type: "error",
                      });
                    }
                  }}
                />
              </DialogContent>
            </Dialog>

            <ScopeSelect
              scopeMode={scopeMode}
              selectedCount={selectedCount}
              totalReadyCount={totalReadyCount}
              onChangeMode={onScopeModeChange}
              onOpenDialog={onOpenScopeDialog}
            />

            <div className="flex-1" />

            {streaming ? (
              <Button
                type="button"
                aria-label="Stop generating"
                onClick={onStop}
                className="size-11 rounded-full bg-[var(--user-bubble-bg)] text-[var(--user-bubble-fg)] hover:opacity-90"
              >
                <Square className="size-4" strokeWidth={1.8} aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                aria-label="Send question"
                disabled={disabled || !question.trim()}
                onClick={submitCurrent}
                className="size-11 rounded-full bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-40"
              >
                <SendHorizontal
                  className="size-4"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </Button>
            )}
          </div>
        </div>

        <p className="mt-2.5 text-center text-[12px] text-[var(--muted)]">
          Answers come only from your uploaded documents. Check the citations
          before relying on them.
        </p>
      </div>
    </div>
  );
}
