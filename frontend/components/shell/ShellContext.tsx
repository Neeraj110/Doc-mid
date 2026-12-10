"use client";

import type { ReactNode } from "react";
import { useShellStore } from "@/lib/stores/useShellStore";

export function ShellProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useShell() {
  return useShellStore();
}
