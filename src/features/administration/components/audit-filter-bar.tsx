"use client";

import React from "react";
import { Search, RotateCcw } from "lucide-react";

interface CohortOption {
  id: string;
  code: string;
  name: string;
}

interface AuditFilterBarProps {
  cohorts: CohortOption[];
  selectedCohort: string;
  onCohortChange: (cohort: string) => void;
  selectedEntity: string;
  onEntityChange: (entity: string) => void;
  selectedAction: string;
  onActionChange: (action: string) => void;
  startDate: string;
  onStartDateChange: (date: string) => void;
  endDate: string;
  onEndDateChange: (date: string) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onReset: () => void;
}

const COMMON_ENTITIES = [
  { value: "all", label: "All Entities" },
  { value: "role_grants", label: "Role Grants (Permissions)" },
  { value: "policy_versions", label: "Policy Versions" },
  { value: "approval_requests", label: "Approval Decisions" },
  { value: "import_jobs", label: "Import Pipeline" },
  { value: "cohorts", label: "Cohorts" },
  { value: "wallets", label: "Wallets & Ledgers" },
  { value: "stock_adjustments", label: "Inventory & Stock" },
  { value: "award_corrections", label: "Award Corrections" },
];

const COMMON_ACTIONS = [
  { value: "all", label: "All Actions" },
  { value: "approved", label: "Approved Events" },
  { value: "executed", label: "Executed / Applied" },
  { value: "insert", label: "Created / Staged" },
  { value: "update", label: "Updated / Modified" },
  { value: "withdrawn", label: "Withdrawn / Cancelled" },
  { value: "revoked", label: "Revoked Grants" },
];

export function AuditFilterBar({
  cohorts,
  selectedCohort,
  onCohortChange,
  selectedEntity,
  onEntityChange,
  selectedAction,
  onActionChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  searchQuery,
  onSearchChange,
  onReset,
}: AuditFilterBarProps) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs">
      {/* Row 1: Search & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            placeholder="Search audit trail by reason, action, entity key, or code..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-lg border border-border py-2 pr-4 pl-9 text-xs text-foreground placeholder:text-zinc-400 focus:border-purple-600 focus:outline-hidden"
          />
        </div>

        <button
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Filters</span>
        </button>
      </div>

      {/* Row 2: Selects & Date Range */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Cohort Filter */}
        <div>
          <label className="block text-[11px] font-semibold text-muted-foreground uppercase">
            Cohort Scope
          </label>
          <select
            value={selectedCohort}
            onChange={(e) => onCohortChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
          >
            <option value="all">All Accessible Scopes</option>
            {cohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Entity Table Filter */}
        <div>
          <label className="block text-[11px] font-semibold text-muted-foreground uppercase">
            Entity Type
          </label>
          <select
            value={selectedEntity}
            onChange={(e) => onEntityChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
          >
            {COMMON_ENTITIES.map((ent) => (
              <option key={ent.value} value={ent.value}>
                {ent.label}
              </option>
            ))}
          </select>
        </div>

        {/* Action Category Filter */}
        <div>
          <label className="block text-[11px] font-semibold text-muted-foreground uppercase">
            Action Category
          </label>
          <select
            value={selectedAction}
            onChange={(e) => onActionChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
          >
            {COMMON_ACTIONS.map((act) => (
              <option key={act.value} value={act.value}>
                {act.label}
              </option>
            ))}
          </select>
        </div>

        {/* Date Range Start / End */}
        <div>
          <label className="block text-[11px] font-semibold text-muted-foreground uppercase">
            Date Range
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="date"
              value={startDate ? startDate.split("T")[0] : ""}
              onChange={(e) =>
                onStartDateChange(
                  e.target.value ? new Date(e.target.value).toISOString() : "",
                )
              }
              className="w-1/2 rounded-lg border border-border px-2 py-1 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
            />
            <span className="text-zinc-400">to</span>
            <input
              type="date"
              value={endDate ? endDate.split("T")[0] : ""}
              onChange={(e) =>
                onEndDateChange(
                  e.target.value
                    ? new Date(`${e.target.value}T23:59:59Z`).toISOString()
                    : "",
                )
              }
              className="w-1/2 rounded-lg border border-border px-2 py-1 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
