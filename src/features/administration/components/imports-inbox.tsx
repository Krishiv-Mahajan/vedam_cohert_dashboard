"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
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

interface CohortSummary {
  id: string;
  code: string;
  name: string;
}

interface ImportsInboxProps {
  jobs: ImportJobItem[];
  cohorts: CohortSummary[];
  canCreate: boolean;
}

export function ImportsInbox({ jobs, cohorts, canCreate }: ImportsInboxProps) {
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
      {/* Settings Subnav Tabs */}
      <div className="flex border-b border-zinc-200">
        <Link
          href="/settings/cohorts"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-700"
        >
          Cohorts (A01)
        </Link>
        <Link
          href="/settings/policies"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-700"
        >
          Policies (A03)
        </Link>
        <Link
          href="/settings/roles"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-700"
        >
          Roles &amp; Access (A04)
        </Link>
        <Link
          href="/approvals"
          className="border-b-2 border-transparent px-4 py-2.5 text-xs font-medium text-zinc-500 transition-colors hover:border-zinc-300 hover:text-zinc-700"
        >
          Decisions &amp; Approvals (A05)
        </Link>
        <Link
          href="/settings/imports"
          className="border-b-2 border-purple-600 px-4 py-2.5 text-xs font-semibold text-purple-700"
        >
          Imports &amp; Reconcile (A06)
        </Link>
      </div>

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-zinc-900">
              Programme &amp; Cohort Imports
            </h1>
            <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
              Desk A06
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-xs text-zinc-500">
            Controlled ingestion and dry-run reconciliation for 180-day
            curriculum plans, phases, and sessions. Enforces two-person
            separation of duties prior to live data mutation.
          </p>
        </div>

        <CreateImportDialog cohorts={cohorts} canCreate={canCreate} />
      </div>

      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Jobs */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-zinc-500">
                Total Import Jobs
              </div>
              <div className="text-xl font-bold text-zinc-900">{totalJobs}</div>
            </div>
          </div>
        </div>

        {/* Pending Approval */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Clock className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-zinc-500">
                Awaiting 2nd Approval
              </div>
              <div className="text-xl font-bold text-blue-900">
                {pendingApproval}
              </div>
            </div>
          </div>
        </div>

        {/* Executed & Completed */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-zinc-500">
                Executed &amp; Applied
              </div>
              <div className="text-xl font-bold text-emerald-900">
                {completedJobs}
              </div>
            </div>
          </div>
        </div>

        {/* Drafts or Running */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-zinc-500">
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-xs">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by source reference, cohort or requester..."
            className="w-full rounded-lg border border-zinc-300 py-1.5 pr-3 pl-9 text-xs text-zinc-900 focus:border-purple-600 focus:outline-hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Cohort Filter */}
          <select
            value={selectedCohort}
            onChange={(e) => setSelectedCohort(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900 focus:border-purple-600 focus:outline-hidden"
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900 focus:border-purple-600 focus:outline-hidden"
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
          <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50/50 p-12 text-center">
            <FileSpreadsheet className="mx-auto h-10 w-10 text-zinc-400" />
            <h3 className="mt-3 text-sm font-semibold text-zinc-900">
              No import jobs found
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500">
              {jobs.length === 0
                ? "No programme or cohort import jobs have been staged yet. Click 'New Import' to start."
                : "No import jobs match the selected filter criteria."}
            </p>
          </div>
        ) : (
          filteredJobs.map((job) => <ImportJobCard key={job.id} job={job} />)
        )}
      </div>
    </div>
  );
}
