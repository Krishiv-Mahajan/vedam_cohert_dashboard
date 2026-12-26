"use client";

import React, { useState, useMemo } from "react";
import {
  Search,
  Filter,
  GraduationCap,
  PlayCircle,
  Users,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import type { CohortItem } from "../types/cohorts";
import { CohortCard } from "./cohort-card";
import { CreateCohortDialog } from "./create-cohort-dialog";
import { EmptyState } from "@/components/shared/EmptyState";

interface CohortsInboxProps {
  cohorts: CohortItem[];
  isGovernance: boolean;
  isCurriculumLead: boolean;
}

export function CohortsInbox({
  cohorts,
  isGovernance,
  isCurriculumLead,
}: CohortsInboxProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const canCreate = isGovernance || isCurriculumLead;

  // Filtered Cohorts
  const filteredCohorts = useMemo(() => {
    return cohorts.filter((cohort) => {
      const matchesSearch =
        searchQuery === "" ||
        cohort.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        cohort.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (cohort.summary ?? "")
          .toLowerCase()
          .includes(searchQuery.toLowerCase());

      const matchesStatus =
        statusFilter === "all" || cohort.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [cohorts, searchQuery, statusFilter]);

  // Aggregate Metrics
  const totalCohorts = cohorts.length;
  const activeOrScheduled = cohorts.filter((c) =>
    ["active", "scheduled"].includes(c.status),
  ).length;
  const totalCapacity = cohorts.reduce((acc, c) => acc + c.totalCapacity, 0);
  const isD03Resolved = cohorts.length > 0 ? cohorts[0].isD03Resolved : false;

  return (
    <div className="space-y-6">
      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Cohorts */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Total Cohorts
              </div>
              <div className="text-xl font-bold text-foreground">
                {totalCohorts}
              </div>
            </div>
          </div>
        </div>

        {/* Active & Scheduled */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <PlayCircle className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Active &amp; Scheduled
              </div>
              <div className="text-xl font-bold text-foreground">
                {activeOrScheduled}
              </div>
            </div>
          </div>
        </div>

        {/* Total Track Capacity */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Track Seat Allocations
              </div>
              <div className="text-xl font-bold text-foreground">
                {totalCapacity} Seats
              </div>
            </div>
          </div>
        </div>

        {/* Launch Gate D03 Indicator */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                isD03Resolved
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              {isD03Resolved ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <AlertTriangle className="h-5 w-5" />
              )}
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                D03 Timezone Gate
              </div>
              <div
                className={`text-sm font-bold ${
                  isD03Resolved ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                {isD03Resolved ? "Resolved" : "Open / Unratified"}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* D03 Launch Gate Banner if unresolved */}
      {!isD03Resolved && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">Launch Decision D03 Note:</span>{" "}
              The official programme calendar launch timezone (e.g.{" "}
              <code>Asia/Kolkata</code> vs <code>America/Los_Angeles</code>)
              remains an unresolved policy decision. While draft cohorts and
              calendars can be configured, calendar approvals and status
              transitions to <code>scheduled</code> / <code>active</code> are
              held until D03 is ratified by Governance.
            </div>
          </div>
        </div>
      )}

      {/* Filter and Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          {/* Search Input */}
          <div className="relative max-w-xs min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code, name, summary..."
              className="w-full rounded-lg border border-border bg-card py-1.5 pr-3 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:outline-hidden"
            />
          </div>

          {/* Status Dropdown */}
          <div className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
            >
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        {/* Create Cohort Action */}
        <CreateCohortDialog canCreate={canCreate} />
      </div>

      {/* Cohorts Grid */}
      {filteredCohorts.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredCohorts.map((cohort) => (
            <CohortCard key={cohort.id} cohort={cohort} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={GraduationCap}
          title="No cohorts found"
          description={
            searchQuery || statusFilter !== "all"
              ? "No cohorts match your active search filters."
              : "No cohorts have been drafted yet. Click 'Create Cohort' to get started."
          }
        />
      )}
    </div>
  );
}
