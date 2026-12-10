"use client";

import { ChevronDown, Files, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DocType, DocumentItem } from "@/lib/api/types";
import { cn } from "@/lib/cn";

interface ScopeSelectProps {
  scopeMode: "all" | "custom";
  selectedCount: number;
  totalReadyCount: number;
  onChangeMode: (mode: "all" | "custom") => void;
  onOpenDialog: () => void;
}

export function ScopeSelect({
  scopeMode,
  selectedCount,
  totalReadyCount,
  onChangeMode,
  onOpenDialog,
}: ScopeSelectProps) {
  const allLabel = `All documents (${totalReadyCount})`;
  const customTriggerLabel =
    selectedCount > 0
      ? `${selectedCount} selected document${selectedCount === 1 ? "" : "s"}`
      : "Choose documents...";

  const items = {
    all: allLabel,
    custom: customTriggerLabel,
  };

  return (
    <div>
      <Select
        value={scopeMode}
        items={items}
        onValueChange={(nextValue) => {
          if (!nextValue) return;
          const next = nextValue as "all" | "custom";
          onChangeMode(next);
          if (next === "custom") {
            onOpenDialog();
          }
        }}
      >
        <SelectTrigger
          id="composer-scope-select"
          aria-label="Document search scope"
          className="h-[44px] max-w-[210px] rounded-full border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-[13px] font-medium text-[var(--ink)]"
        >
          <Files
            className="size-3.5 shrink-0 text-[var(--muted)]"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <SelectValue />
        </SelectTrigger>

        <SelectContent side="top" align="start" sideOffset={8} className="w-64">
          <SelectItem value="all" className="items-start py-2.5">
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium text-[var(--ink)]">{allLabel}</span>
              <span className="text-[11px] font-normal text-[var(--muted)]">
                Search across every Ready file
              </span>
            </div>
          </SelectItem>

          <SelectItem
            value="custom"
            className="items-start py-2.5"
            onClick={() => {
              if (scopeMode === "custom") {
                onOpenDialog();
              }
            }}
          >
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
                <SlidersHorizontal className="size-3.5 text-[var(--accent-ink)]" />
                <span>
                  {scopeMode === "custom"
                    ? `Edit selection (${selectedCount})`
                    : "Choose documents..."}
                </span>
              </span>
              <span className="text-[11px] font-normal text-[var(--muted)]">
                Filter answers to specific files
              </span>
            </div>
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

const DOC_BADGE_STYLES: Record<DocType, string> = {
  pdf: "bg-[var(--pdf-bg)] text-[var(--pdf-fg)]",
  docx: "bg-[var(--docx-bg)] text-[var(--docx-fg)]",
  csv: "bg-[var(--ok-bg)] text-[var(--ok-fg)]",
  txt: "bg-[var(--txt-bg)] text-[var(--txt-fg)]",
};

interface ScopeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readyDocs: DocumentItem[];
  selectedDocIds: string[];
  onSaveSelection: (ids: string[]) => void;
  triggerLabel: string;
}

function getInitialDraftIds(
  selectedDocIds: string[],
  readyDocs: DocumentItem[]
): string[] {
  return selectedDocIds.length > 0
    ? selectedDocIds
    : readyDocs.map((d) => d.id);
}

export function ScopeDialog({
  open,
  onOpenChange,
  readyDocs,
  selectedDocIds,
  onSaveSelection,
  triggerLabel,
}: ScopeDialogProps) {
  const [prevOpen, setPrevOpen] = useState(open);
  const [draftIds, setDraftIds] = useState<string[]>(() =>
    getInitialDraftIds(selectedDocIds, readyDocs)
  );

  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setDraftIds(getInitialDraftIds(selectedDocIds, readyDocs));
    }
  }

  const allChecked =
    readyDocs.length > 0 && draftIds.length === readyDocs.length;

  function toggleAll() {
    setDraftIds(allChecked ? [] : readyDocs.map((d) => d.id));
  }

  function toggleDoc(id: string) {
    setDraftIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="outline"
            className="h-[44px] max-w-[200px] gap-1.5 rounded-full border-[var(--border-strong)] bg-[var(--surface)] px-4 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--border-input)] hover:bg-[var(--track)]/50"
          />
        }
      >
        <span className="truncate">{triggerLabel}</span>
        <ChevronDown
          className="size-4 shrink-0 text-[var(--muted)]"
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </DialogTrigger>

      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Document scope</DialogTitle>
          <DialogDescription>
            Choose which Ready documents DocMind searches when answering in this
            conversation.
          </DialogDescription>
        </DialogHeader>

        {readyDocs.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px] text-[var(--muted)]">
            No ready documents yet. Upload files in Documents first.
          </div>
        ) : (
          <div className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5">
              <label className="flex min-w-0 cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-[var(--ink)]">
                <Checkbox
                  checked={allChecked}
                  onCheckedChange={toggleAll}
                  aria-label="Select all ready documents"
                />
                <span className="truncate">Select all ({readyDocs.length})</span>
              </label>
              <span className="shrink-0 rounded-full bg-[var(--track)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--ink-2)]">
                {draftIds.length} selected
              </span>
            </div>

            <div className="max-h-64 space-y-1.5 overflow-y-auto overscroll-contain pr-1">
              {readyDocs.map((doc) => {
                const checked = draftIds.includes(doc.id);
                return (
                  <label
                    key={doc.id}
                    className={cn(
                      "flex min-h-[46px] min-w-0 cursor-pointer items-center gap-3 rounded-[12px] border px-3 py-2 transition-colors",
                      checked
                        ? "border-[var(--border-strong)] bg-[var(--track)]/55"
                        : "border-transparent hover:bg-[var(--track)]/40"
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleDoc(doc.id)}
                    />
                    <span
                      title={doc.name}
                      className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--ink)]"
                    >
                      {doc.name}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase",
                        DOC_BADGE_STYLES[doc.type] ??
                          "bg-[var(--track)] text-[var(--muted)]"
                      )}
                    >
                      {doc.type}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-[10px] border-[var(--border-strong)] bg-transparent px-4 text-[var(--ink)] hover:bg-[var(--track)]"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={readyDocs.length > 0 && draftIds.length === 0}
            onClick={() => {
              onSaveSelection(draftIds);
              onOpenChange(false);
            }}
            className="h-10 rounded-[10px] bg-[var(--accent)] px-4 font-semibold text-white hover:opacity-95"
          >
            Apply scope
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
