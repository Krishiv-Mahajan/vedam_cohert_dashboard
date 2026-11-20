"use client";

import React, { useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Inbox,
  Filter,
  Clock,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Layers,
  Shield,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SubmitApprovalDialog } from "./submit-approval-dialog";
import type {
  ApprovalKind,
  ApprovalRequestItem,
  ApprovalStatus,
  PaginatedResult,
} from "../types/approvals";

interface ApprovalsInboxProps {
  activeTab: "pending" | "mine" | "history";
  result: PaginatedResult<ApprovalRequestItem>;
  selectedKind?: ApprovalKind;
  selectedStatus?: ApprovalStatus;
}

const TABS = [
  { id: "pending", label: "Pending Approvals" },
  { id: "mine", label: "My Submitted Requests" },
  { id: "history", label: "Approval History" },
] as const;

const KINDS: { value: ApprovalKind | ""; label: string }[] = [
  { value: "", label: "All Request Kinds" },
  { value: "budget", label: "Budget" },
  { value: "quote", label: "Quote" },
  { value: "commitment", label: "Commitment" },
  { value: "stock_exception", label: "Stock Exception" },
  { value: "policy_exception", label: "Policy Exception" },
  { value: "emergency_exception", label: "Emergency Exception" },
];

const HISTORY_STATUSES: { value: ApprovalStatus | ""; label: string }[] = [
  { value: "", label: "All History Statuses" },
  { value: "approved", label: "Approved" },
  { value: "declined", label: "Declined" },
  { value: "changes_requested", label: "Changes Requested" },
  { value: "withdrawn", label: "Withdrawn" },
];

const MINE_STATUSES: { value: ApprovalStatus | ""; label: string }[] = [
  { value: "", label: "All Statuses" },
  { value: "submitted", label: "Pending Review" },
  { value: "changes_requested", label: "Changes Requested" },
  { value: "approved", label: "Approved" },
  { value: "declined", label: "Declined" },
  { value: "withdrawn", label: "Withdrawn" },
];

export function ApprovalsInbox({
  activeTab,
  result,
  selectedKind,
  selectedStatus,
}: ApprovalsInboxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const updateQueryParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    startTransition(() => {
      router.push(`/approvals?${params.toString()}`);
    });
  };

  const handleTabChange = (tabId: string) => {
    updateQueryParams({
      tab: tabId === "pending" ? null : tabId,
      status: null, // reset status filter on tab change
      page: null, // reset page
    });
  };

  const handleKindChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    updateQueryParams({
      kind: val || null,
      page: null, // reset page
    });
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    updateQueryParams({
      status: val || null,
      page: null, // reset page
    });
  };

  const handlePageChange = (newPage: number) => {
    updateQueryParams({
      page: newPage > 1 ? String(newPage) : null,
    });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return (
          <span className="inline-flex items-center rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Approved
          </span>
        );
      case "declined":
        return (
          <span className="inline-flex items-center rounded-full border border-destructive/20 bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
            <XCircle className="mr-1 h-3 w-3" />
            Declined
          </span>
        );
      case "changes_requested":
        return (
          <span className="inline-flex items-center rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <Clock className="mr-1 h-3 w-3" />
            Changes Requested
          </span>
        );
      case "withdrawn":
        return (
          <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
            Withdrawn
          </span>
        );
      case "submitted":
      default:
        return (
          <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
            <Clock className="mr-1 h-3 w-3" />
            Pending Review
          </span>
        );
    }
  };

  const getKindLabel = (kind: string) => {
    return kind.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Operational Approvals
          </h1>
          <p className="text-sm text-muted-foreground">
            Operational review desk for governance, financial, and policy
            exceptions under F38.
          </p>
        </div>
        <SubmitApprovalDialog />
      </div>

      {/* Governed Operational Routing Banner */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-primary">
        <div className="flex items-start gap-3">
          <Shield className="mt-0.5 h-5 w-5 flex-shrink-0 text-primary" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-foreground">
              Governed Operational Routing Active
            </p>
            <p className="leading-relaxed text-muted-foreground">
              Requests are routed according to ratified operational policy:
              Budgets, Quotes & Commitments route to{" "}
              <span className="font-medium text-foreground">
                Finance Lead (W11)
              </span>
              ; Stock Exceptions route to{" "}
              <span className="font-medium text-foreground">
                Rewards Custodian (W09)
              </span>
              ; Policy Exceptions route to{" "}
              <span className="font-medium text-foreground">
                Governance Council (A04)
              </span>
              . Separation of duties and append-only decision audit trails are
              enforced at database boundary.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs and Filters Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                disabled={isPending}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter (shown for history and mine tabs) */}
          {(activeTab === "history" || activeTab === "mine") && (
            <div className="flex items-center gap-1.5">
              <label htmlFor="status-filter" className="sr-only">
                Filter by status
              </label>
              <select
                id="status-filter"
                value={selectedStatus ?? ""}
                onChange={handleStatusChange}
                disabled={isPending}
                className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground shadow-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                {(activeTab === "history"
                  ? HISTORY_STATUSES
                  : MINE_STATUSES
                ).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Kind Filter */}
          <div className="flex items-center gap-1.5">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <label htmlFor="kind-filter" className="sr-only">
              Filter by request kind
            </label>
            <select
              id="kind-filter"
              value={selectedKind ?? ""}
              onChange={handleKindChange}
              disabled={isPending}
              className="rounded-lg border border-input bg-background px-3 py-1.5 text-xs text-foreground shadow-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              {KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Request List or Empty State */}
      {result.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-foreground">
            No approval requests found
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {activeTab === "pending"
              ? "There are no pending requests awaiting review matching your filters."
              : activeTab === "mine"
                ? "You have not submitted any approval requests."
                : "No historical approval decisions recorded yet."}
          </p>
          <p className="mt-3 text-xs text-muted-foreground italic">
            Direct creation of new requests is paused awaiting governance
            ratification.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {result.items.map((request) => (
            <div
              key={request.id}
              className="rounded-xl border border-border bg-card p-5 shadow-sm transition-all hover:border-primary/40 hover:shadow"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {getStatusBadge(request.status)}
                    <span className="inline-flex items-center rounded bg-secondary px-2 py-0.5 font-mono text-[11px] font-medium text-secondary-foreground">
                      {getKindLabel(request.kind)}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      v{request.request_version}
                    </span>
                    {request.cohort_name && (
                      <span className="inline-flex items-center gap-1 rounded bg-muted/60 px-2 py-0.5 text-xs text-muted-foreground">
                        <Layers className="h-3 w-3" />
                        {request.cohort_name}
                      </span>
                    )}
                  </div>

                  <Link
                    href={`/approvals/${request.id}`}
                    className="group block"
                  >
                    <h2 className="text-base font-semibold text-foreground transition-colors group-hover:text-primary">
                      {request.title}
                    </h2>
                  </Link>

                  {request.summary && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {request.summary}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-3 w-3 text-primary" />
                      Approver:{" "}
                      <span className="font-medium text-foreground">
                        {request.approver_role}
                      </span>
                    </span>
                    {request.requester_name && (
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3 w-3" />
                        Requester: {request.requester_name}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(request.created_at).toLocaleDateString(
                        undefined,
                        {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        },
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 md:self-center">
                  <Link href={`/approvals/${request.id}`}>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Details
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination Controls */}
      {result.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">
            Showing Page{" "}
            <span className="font-medium text-foreground">{result.page}</span>{" "}
            of{" "}
            <span className="font-medium text-foreground">
              {result.totalPages}
            </span>{" "}
            ({result.total} total items)
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(result.page - 1)}
              disabled={result.page <= 1 || isPending}
              className="gap-1 text-xs"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handlePageChange(result.page + 1)}
              disabled={result.page >= result.totalPages || isPending}
              className="gap-1 text-xs"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
