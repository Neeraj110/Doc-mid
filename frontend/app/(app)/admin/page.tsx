"use client";

import { Menu, RefreshCw, Shield } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AdminDocumentsPanel } from "@/components/admin/AdminDocumentsPanel";
import { AdminJobsPanel } from "@/components/admin/AdminJobsPanel";
import { AdminOverviewPanel } from "@/components/admin/AdminOverviewPanel";
import { AdminUsersPanel } from "@/components/admin/AdminUsersPanel";
import { useShell } from "@/components/shell/ShellContext";
import { SidebarExpandButton } from "@/components/shell/SidebarToggle";
import { CollapsedThemeToggle, ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { BullMQJobState } from "@/lib/api/admin";
import { cn } from "@/lib/cn";
import {
  useAdminDocuments,
  useAdminJobs,
  useAdminOverview,
  useAdminUsers,
} from "@/lib/hooks/useAdmin";
import { useAuth } from "@/lib/hooks/useAuth";

type AdminTab = "overview" | "users" | "documents" | "jobs";

const TABS: Array<{ id: AdminTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "Users" },
  { id: "documents", label: "Documents" },
  { id: "jobs", label: "Queue Jobs" },
];

export default function AdminPage() {
  const router = useRouter();
  const { openMobileNav } = useShell();
  const { user, isLoading: authLoading } = useAuth(true);
  const isAdmin = user?.role === "admin";

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const tabRefs = useRef<Record<AdminTab, HTMLButtonElement | null>>({
    overview: null,
    users: null,
    documents: null,
    jobs: null,
  });

  // Users filter/pagination state
  const [userSearchInput, setUserSearchInput] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState<
    "all" | "true" | "false"
  >("all");
  const [userPage, setUserPage] = useState(1);

  // Documents filter/pagination state
  const [docSearchInput, setDocSearchInput] = useState("");
  const [docSearch, setDocSearch] = useState("");
  const [docTypeFilter, setDocTypeFilter] = useState("all");
  const [docStatusFilter, setDocStatusFilter] = useState("all");
  const [docPage, setDocPage] = useState(1);

  // Jobs filter state
  const [jobState, setJobState] = useState<BullMQJobState>("failed");

  useEffect(() => {
    if (!authLoading && user && user.role !== "admin") {
      router.replace("/chat");
    }
  }, [authLoading, router, user]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setUserSearch(userSearchInput);
      setUserPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [userSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDocSearch(docSearchInput);
      setDocPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [docSearchInput]);

  const overview = useAdminOverview(isAdmin);
  const adminUsers = useAdminUsers(isAdmin && activeTab === "users", {
    page: userPage,
    q: userSearch,
    isActive: userStatusFilter,
  });
  const adminDocs = useAdminDocuments(isAdmin && activeTab === "documents", {
    page: docPage,
    q: docSearch,
    fileType: docTypeFilter,
    status: docStatusFilter,
  });
  const adminJobs = useAdminJobs(isAdmin && activeTab === "jobs", jobState);

  function handleTabKeyDown(
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const nextTab = TABS[nextIdx]!.id;
      setActiveTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  }

  if (authLoading || !user || !isAdmin) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <p className="text-[14px] text-[var(--muted)]">
          {user && !isAdmin
            ? "Admin access required. Redirecting..."
            : "Loading admin dashboard..."}
        </p>
      </main>
    );
  }

  return (
    <main className="min-w-0 flex-1">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 md:hidden">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Open navigation menu"
            onClick={openMobileNav}
            className="size-11 rounded-[10px]"
          >
            <Menu className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </Button>
          <span className="font-heading text-[16px] font-semibold">Admin</span>
        </div>

        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <Button
            type="button"
            variant="outline"
            onClick={() => void overview.refetchAll()}
            className="h-[44px] gap-2 rounded-full border-[var(--border-strong)] px-3.5 text-[13px] font-semibold"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </header>

      <div className="space-y-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <SidebarExpandButton className="mt-0.5" />
            <CollapsedThemeToggle className="mt-0.5" />
            <div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-8 items-center justify-center rounded-[10px] bg-[var(--accent-tint)] text-[var(--accent-ink)]">
                  <Shield className="size-4" aria-hidden="true" />
                </span>
                <h1 className="font-heading text-[28px] leading-tight font-semibold text-[var(--ink)]">
                  Admin Dashboard
                </h1>
              </div>
              <p className="mt-1 text-[14px] text-[var(--muted)]">
                Monitor system health, manage users and workspace documents, and
                inspect ingestion jobs.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => void overview.refetchAll()}
            className="hidden h-[44px] gap-2 rounded-full border-[var(--border-strong)] px-4 text-[13px] font-semibold md:inline-flex"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Refresh overview
          </Button>
        </div>

        {/* Single-row scrollable tablist with non-color-only selected indicator */}
        <div
          role="tablist"
          aria-label="Admin sections"
          className="flex flex-nowrap gap-1 overflow-x-auto border-b border-[var(--border)]"
        >
          {TABS.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`admin-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={cn(
                  "relative min-h-[44px] shrink-0 px-4 text-[14px] font-medium transition-colors",
                  selected
                    ? "text-[var(--accent-ink)] after:absolute after:inset-x-2 after:bottom-0 after:border-b-[3px] after:border-[var(--accent)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`admin-tab-${activeTab}`}
          className="pt-1"
        >
          {activeTab === "overview" && (
            <AdminOverviewPanel
              dashboard={overview.dashboard}
              health={overview.health}
              aiAnalytics={overview.aiAnalytics}
              costAnalytics={overview.costAnalytics}
              isLoading={overview.isLoading}
            />
          )}

          {activeTab === "users" && (
            <AdminUsersPanel
              currentUserId={user.id}
              users={adminUsers.users}
              pagination={adminUsers.pagination}
              isLoading={adminUsers.isLoading}
              search={userSearchInput}
              onSearchChange={setUserSearchInput}
              statusFilter={userStatusFilter}
              onStatusFilterChange={(val) => {
                setUserStatusFilter(val);
                setUserPage(1);
              }}
              page={userPage}
              onPageChange={setUserPage}
              isUpdating={adminUsers.updateStatusMutation.isPending}
              onUpdateStatus={async (payload) => {
                await adminUsers.updateStatusMutation.mutateAsync(payload);
                toast.add({
                  title: payload.isActive ? "User activated" : "User blocked",
                  type: "success",
                });
              }}
            />
          )}

          {activeTab === "documents" && (
            <AdminDocumentsPanel
              documents={adminDocs.documents}
              pagination={adminDocs.pagination}
              isLoading={adminDocs.isLoading}
              search={docSearchInput}
              onSearchChange={setDocSearchInput}
              fileType={docTypeFilter}
              onFileTypeChange={(val) => {
                setDocTypeFilter(val);
                setDocPage(1);
              }}
              status={docStatusFilter}
              onStatusChange={(val) => {
                setDocStatusFilter(val);
                setDocPage(1);
              }}
              page={docPage}
              onPageChange={setDocPage}
              onDeleteDocument={async (documentId) => {
                await adminDocs.deleteMutation.mutateAsync(documentId);
                toast.add({ title: "Document deleted", type: "success" });
              }}
            />
          )}

          {activeTab === "jobs" && (
            <AdminJobsPanel
              state={jobState}
              onStateChange={setJobState}
              counts={adminJobs.counts}
              jobs={adminJobs.jobs}
              isLoading={adminJobs.isLoading}
              onRetryJob={async (jobId) => {
                await adminJobs.retryMutation.mutateAsync(jobId);
                toast.add({ title: "Failed job queued for retry", type: "info" });
              }}
              onRefresh={async () => {
                await adminJobs.refetch();
              }}
            />
          )}
        </div>
      </div>
    </main>
  );
}
