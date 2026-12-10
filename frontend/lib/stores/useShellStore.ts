"use client";

import { create } from "zustand";

interface ShellStoreState {
  mobileNavOpen: boolean;
  sidebarCollapsed: boolean;
  setMobileNavOpen: (open: boolean) => void;
  openMobileNav: () => void;
  closeMobileNav: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
}

export const useShellStore = create<ShellStoreState>((set) => ({
  mobileNavOpen: false,
  sidebarCollapsed: false,
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  openMobileNav: () => set({ mobileNavOpen: true }),
  closeMobileNav: () => set({ mobileNavOpen: false }),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
}));
