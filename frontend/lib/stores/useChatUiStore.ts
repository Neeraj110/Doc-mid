"use client";

import { create } from "zustand";
import type { Citation, RetrievalTraceStep } from "@/lib/api/types";

interface ChatUiStoreState {
  scopeMode: "all" | "custom";
  selectedDocIds: string[];
  scopeDialogOpen: boolean;
  activeCitationIndex: number | null;
  panelCitationsOverride: Citation[] | null;
  panelTraceOverride: RetrievalTraceStep[] | null;
  sourcesSheetOpen: boolean;
  setScopeMode: (mode: "all" | "custom") => void;
  setSelectedDocIds: (ids: string[]) => void;
  setScopeDialogOpen: (open: boolean) => void;
  setActiveCitationIndex: (index: number | null) => void;
  setPanelCitationsOverride: (citations: Citation[] | null) => void;
  setPanelTraceOverride: (steps: RetrievalTraceStep[] | null) => void;
  setSourcesSheetOpen: (open: boolean) => void;
  resetForNewQuestion: () => void;
}

export const useChatUiStore = create<ChatUiStoreState>((set) => ({
  scopeMode: "all",
  selectedDocIds: [],
  scopeDialogOpen: false,
  activeCitationIndex: null,
  panelCitationsOverride: null,
  panelTraceOverride: null,
  sourcesSheetOpen: false,
  setScopeMode: (scopeMode) => set({ scopeMode }),
  setSelectedDocIds: (selectedDocIds) => set({ selectedDocIds }),
  setScopeDialogOpen: (scopeDialogOpen) => set({ scopeDialogOpen }),
  setActiveCitationIndex: (activeCitationIndex) => set({ activeCitationIndex }),
  setPanelCitationsOverride: (panelCitationsOverride) =>
    set({ panelCitationsOverride }),
  setPanelTraceOverride: (panelTraceOverride) => set({ panelTraceOverride }),
  setSourcesSheetOpen: (sourcesSheetOpen) => set({ sourcesSheetOpen }),
  resetForNewQuestion: () =>
    set({
      panelCitationsOverride: null,
      panelTraceOverride: null,
      activeCitationIndex: null,
    }),
}));
