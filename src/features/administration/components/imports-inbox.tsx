"use client";

import React, { useState, useMemo } from "react";
import {
  FileSpreadsheet,
  Search,
  CheckCircle2,
  Clock,
  Layers,
} from "lucide-react";
import type { ImportJobItem } from "../types/imports";
import { ImportJobCard } from "./import-job-card";
import { CreateImportDialog } from "./create-import-dialog";
import { EmptyState } from "@/components/shared/EmptyState";

interface CohortSummary {
  id: string;
  code: string;
  name: string;
}

interface ImportsInboxProps {
  jobs: ImportJobItem[];
  cohorts: CohortSummary[];
  canCreate: boolean;
  canImportRoster?: boolean;
}

export function ImportsInbox({
  jobs,
  cohorts,
  canCreate,
  canImportRoster,
}: ImportsInboxProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCohort, setSelectedCohort] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      const matchesSearch =
        searchQuery === "" ||
        job.sourceReference.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (job.cohortCode &&
          job.cohortCode.toLowerCase().includes(searchQuery.toLowerCase())) ||
        job.requesterName?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCohort =
        selectedCohort === "all" || job.cohortId === selectedCohort;

      const matchesStatus =
        statusFilter === "all" || job.status === statusFilter;

      return matchesSearch && matchesCohort && matchesStatus;
    });
  }, [jobs, searchQuery, selectedCohort, statusFilter]);

  // Aggregate Metrics
  const totalJobs = jobs.length;
  const pendingApproval = jobs.filter((j) => j.status === "validated").length;
  const completedJobs = jobs.filter((j) => j.status === "completed").length;
  const draftOrRunning = jobs.filter((j) =>
    ["draft", "running"].includes(j.status),
  ).length;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-foreground">
              Programme &amp; Cohort Imports
            </h2>
            <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
              Desk A06
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Controlled ingestion and dry-run reconciliation for 180-day
            curriculum plans, phases, and sessions. Enforces two-person
            separation of duties prior to live data mutation.
          </p>
        </div>

        <CreateImportDialog
          cohorts={cohorts}
          canCreate={canCreate}
          canImportRoster={canImportRoster}
        />
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Jobs */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Total Import Jobs
              </div>
              <div className="text-xl font-bold text-foreground">
                {totalJobs}
              </div>
            </div>
          </div>
        </div>

        {/* Pending Approval */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Awaiting 2nd Approval
              </div>
              <div className="text-xl font-bold text-blue-900">
                {pendingApproval}
              </div>
            </div>
          </div>
        </div>

        {/* Executed & Completed */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Executed &amp; Applied
              </div>
              <div className="text-xl font-bold text-emerald-900">
                {completedJobs}
              </div>
            </div>
          </div>
        </div>

        {/* Drafts or Running */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">
                Drafts &amp; Staging
              </div>
              <div className="text-xl font-bold text-amber-900">
                {draftOrRunning}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="relative w-full min-w-0 flex-1 sm:min-w-[240px]">
          <Search
            className="absolute top-2.5 left-3 h-4 w-4 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search import jobs by source reference, cohort, or requester"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by source reference, cohort or requester..."
            className="w-full rounded-lg border border-border py-1.5 pr-3 pl-9 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
          />
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {/* Cohort Filter */}
          <select
            aria-label="Filter import jobs by cohort"
            value={selectedCohort}
            onChange={(e) => setSelectedCohort(e.target.value)}
            className="w-full max-w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden sm:w-auto"
          >
            <option value="all">All Cohorts</option>
            {cohorts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            aria-label="Filter import jobs by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Drafts</option>
            <option value="validated">Validated (Ready to Approve)</option>
            <option value="approved">Approved (Ready to Execute)</option>
            <option value="completed">Completed</option>
            <option value="partially_failed">Partially Failed</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Import Jobs List */}
      <div className="space-y-3">
        {filteredJobs.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No import jobs found"
            description={
              jobs.length === 0
                ? "No programme or cohort import jobs have been staged yet. Click 'New Import' to start."
                : "No import jobs match the selected filter criteria."
            }
          />
        ) : (
          filteredJobs.map((job) => <ImportJobCard key={job.id} job={job} />)
        )}
      </div>
    </div>
  );
}
