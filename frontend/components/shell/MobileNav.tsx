"use client";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { User } from "@/lib/api/types";
import { Sidebar } from "./Sidebar";
import { useShell } from "./ShellContext";

export function MobileNav({ user }: { user: User | null }) {
  const { mobileNavOpen, setMobileNavOpen } = useShell();

  return (
    <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
      <SheetContent side="left" className="w-[280px] p-0 sm:max-w-[280px]">
        <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
        <Sidebar user={user} onNavigate={() => setMobileNavOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
