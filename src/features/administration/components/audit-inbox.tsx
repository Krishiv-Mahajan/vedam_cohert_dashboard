"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { History, Scale, Users, Lock } from "lucide-react";
import type { AuditTrailResponse, AuditFilterInput } from "../types/audit";
import { AuditFilterBar } from "./audit-filter-bar";
import { AuditTimelineTable } from "./audit-timeline-table";
import { AuditExportDialog } from "./audit-export-dialog";

interface CohortSummary {
  id: string;
  code: string;
  name: string;
}

interface AuditInboxProps {
  initialData: AuditTrailResponse;
  cohorts: CohortSummary[];
}

export function AuditInbox({ initialData, cohorts }: AuditInboxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [selectedCohort, setSelectedCohort] = useState<string>(
    searchParams.get("cohortId") ?? "all",
  );
  const [selectedEntity, setSelectedEntity] = useState<string>(
    searchParams.get("entityTable") ?? "all",
  );
  const [selectedAction, setSelectedAction] = useState<string>(
    searchParams.get("action") ?? "all",
  );
  const [startDate, setStartDate] = useState<string>(
    searchParams.get("startDate") ?? "",
  );
  const [endDate, setEndDate] = useState<string>(
    searchParams.get("endDate") ?? "",
  );
  const [searchQuery, setSearchQuery] = useState<string>(
    searchParams.get("searchQuery") ?? "",
  );

  const applyFilters = (updates: {
    cohort?: string;
    entity?: string;
    action?: string;
    start?: string;
    end?: string;
    query?: string;
    page?: number;
  }) => {
    const params = new URLSearchParams();

    const c = updates.cohort !== undefined ? updates.cohort : selectedCohort;
    if (c && c !== "all") params.set("cohortId", c);

    const ent = updates.entity !== undefined ? updates.entity : selectedEntity;
    if (ent && ent !== "all") params.set("entityTable", ent);

    const act = updates.action !== undefined ? updates.action : selectedAction;
    if (act && act !== "all") params.set("action", act);

    const s = updates.start !== undefined ? updates.start : startDate;
    if (s) params.set("startDate", s);

    const e = updates.end !== undefined ? updates.end : endDate;
    if (e) params.set("endDate", e);

    const q = updates.query !== undefined ? updates.query : searchQuery;
    if (q) params.set("searchQuery", q);

    const p = updates.page !== undefined ? updates.page : 1;
    if (p > 1) params.set("page", String(p));

    startTransition(() => {
      router.push(`/settings/audit?${params.toString()}`);
    });
  };

  const handleReset = () => {
    setSelectedCohort("all");
    setSelectedEntity("all");
    setSelectedAction("all");
    setStartDate("");
    setEndDate("");
    setSearchQuery("");
    startTransition(() => {
      router.push("/settings/audit");
    });
  };

  const currentFilters: Partial<AuditFilterInput> = {
    cohortId: selectedCohort !== "all" ? selectedCohort : undefined,
    entityTable: selectedEntity !== "all" ? selectedEntity : undefined,
    action: selectedAction !== "all" ? selectedAction : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    searchQuery: searchQuery || undefined,
  };

  // Metrics summary
  const totalEvents = initialData.totalCount;
  const decisionEvents = initialData.events.filter(
    (e) => e.action.includes("decision") || e.action.includes("approved"),
  ).length;
  const permissionEvents = initialData.events.filter(
    (e) => e.entityTable === "role_grants",
  ).length;
  const financialEvents = initialData.events.filter(
    (e) =>
      e.entityTable.includes("wallet") ||
      e.entityTable.includes("xp") ||
      e.entityTable.includes("vc") ||
      e.entityTable.includes("stock") ||
      e.entityTable.includes("award"),
  ).length;

  return (
    <div className="space-y-6">
      {/* Settings Subnav Tabs */}
      <div className="flex flex-wrap border-b border-border">
        <Link
          href="/settings/cohorts"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:text-zinc-700"
        >
          Cohorts (A01)
        </Link>
        <Link
          href="/settings/policies"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:text-zinc-700"
        >
          Policies (A03)
        </Link>
        <Link
          href="/settings/roles"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:text-zinc-700"
        >
          Roles &amp; Access (A04)
        </Link>
        <Link
          href="/approvals"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:text-zinc-700"
        >
          Decisions &amp; Approvals (A05)
        </Link>
        <Link
          href="/settings/imports"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:text-zinc-700"
        >
          Imports &amp; Reconcile (A06)
        </Link>
        <Link
          href="/settings/audit"
          className="border-b-2 border-purple-600 px-4 py-2.5 text-xs font-semibold text-purple-700"
        >
          Audit Trail (A07)
        </Link>
      </div>

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-foreground">
              Audit Trail &amp; Provenance Inspection
            </h2>
            <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
              Desk A07
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Immutable, append-only log of who changed a decision, balance, stock
            record, or permission and why. Enforces scope boundaries and redacts
            credentials.
          </p>
        </div>

        <AuditExportDialog
          currentFilters={currentFilters}
          canExport={initialData.canExport}
        />
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Total Audited Events
            </span>
            <History className="h-4 w-4 text-purple-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {totalEvents}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            Append-only business log
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Decisions &amp; Approvals
            </span>
            <Scale className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {decisionEvents}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            Policy &amp; operational decisions
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Role Grants &amp; Permissions
            </span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {permissionEvents}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            Two-person role modifications
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Financial &amp; Stock Ledgers
            </span>
            <Lock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-foreground">
            {financialEvents}
          </div>
          <div className="mt-1 text-[11px] text-zinc-400">
            Corrections preserve originals
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <AuditFilterBar
        cohorts={cohorts}
        selectedCohort={selectedCohort}
        onCohortChange={(c) => {
          setSelectedCohort(c);
          applyFilters({ cohort: c, page: 1 });
        }}
        selectedEntity={selectedEntity}
        onEntityChange={(ent) => {
          setSelectedEntity(ent);
          applyFilters({ entity: ent, page: 1 });
        }}
        selectedAction={selectedAction}
        onActionChange={(act) => {
          setSelectedAction(act);
          applyFilters({ action: act, page: 1 });
        }}
        startDate={startDate}
        onStartDateChange={(s) => {
          setStartDate(s);
          applyFilters({ start: s, page: 1 });
        }}
        endDate={endDate}
        onEndDateChange={(e) => {
          setEndDate(e);
          applyFilters({ end: e, page: 1 });
        }}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          applyFilters({ query: q, page: 1 });
        }}
        onReset={handleReset}
      />

      {/* Timeline Table */}
      <AuditTimelineTable
        events={initialData.events}
        totalCount={initialData.totalCount}
        page={initialData.page}
        pageSize={initialData.pageSize}
        totalPages={initialData.totalPages}
        onPageChange={(p) => applyFilters({ page: p })}
        isLoading={isPending}
      />
    </div>
  );
}
