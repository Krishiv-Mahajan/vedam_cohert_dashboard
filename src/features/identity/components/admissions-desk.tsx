"use client";

import React, { useState, useMemo } from "react";
import {
  Users,
  Search,
  CheckCircle2,
  Clock,
  HelpCircle,
  XCircle,
  AlertTriangle,
  GraduationCap,
  Building,
  ChevronRight,
} from "lucide-react";
import type { AdmissionsApplicationItem } from "../types/application";
import { AdmissionsDecisionDialog } from "./admissions-decision-dialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { useRouter } from "next/navigation";

interface AdmissionsDeskProps {
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  eligibleAcademicYears: number[];
  applications: AdmissionsApplicationItem[];
  canDecide?: boolean;
  currentUserId?: string | null;
}

export function AdmissionsDesk({
  cohortId,
  cohortCode,
  cohortName,
  eligibleAcademicYears,
  applications,
  canDecide = true,
  currentUserId,
}: AdmissionsDeskProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [onlyConflicts, setOnlyConflicts] = useState<boolean>(false);
  const [reviewingApp, setReviewingApp] =
    useState<AdmissionsApplicationItem | null>(null);

  // Filtered applications
  const filteredApps = useMemo(() => {
    return applications.filter((app) => {
      // 1. Status filter
      if (selectedStatus === "pending") {
        if (!["submitted", "under_review"].includes(app.status)) return false;
      } else if (selectedStatus !== "all" && app.status !== selectedStatus) {
        return false;
      }

      // 2. Year filter
      if (
        selectedYear !== "all" &&
        String(app.academic_year) !== selectedYear
      ) {
        return false;
      }

      // 3. Conflicts filter
      if (onlyConflicts && !app.has_conflict_or_duplicate) {
        return false;
      }

      // 4. Search query
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = app.applicant_name.toLowerCase().includes(q);
        const matchesDisplayName = (app.applicant_display_name || "")
          .toLowerCase()
          .includes(q);
        const matchesInstitution = (app.institution_name || "")
          .toLowerCase()
          .includes(q);
        const matchesProgramme = (app.programme_of_study || "")
          .toLowerCase()
          .includes(q);

        if (
          !matchesName &&
          !matchesDisplayName &&
          !matchesInstitution &&
          !matchesProgramme
        ) {
          return false;
        }
      }

      return true;
    });
  }, [applications, selectedStatus, selectedYear, onlyConflicts, searchQuery]);

  // Aggregate metrics
  const totalApps = applications.length;
  const pendingCount = applications.filter((a) =>
    ["submitted", "under_review"].includes(a.status),
  ).length;
  const needsInfoCount = applications.filter(
    (a) => a.status === "needs_information",
  ).length;
  const acceptedCount = applications.filter(
    (a) => a.status === "accepted",
  ).length;
  const declinedCount = applications.filter(
    (a) => a.status === "declined",
  ).length;
  const flaggedCount = applications.filter(
    (a) => !a.is_academic_year_eligible || a.has_conflict_or_duplicate,
  ).length;

  const handleDecisionSuccess = () => {
    router.refresh();
  };

  return (
    <div className="space-y-6" data-cohort-id={cohortId}>
      {/* Header Info */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/50 px-4 py-2.5 text-xs text-muted-foreground">
        <div>
          Admissions Desk for{" "}
          <strong className="text-foreground">{cohortCode}</strong> ·{" "}
          {cohortName}
        </div>
        <div>
          Eligible Intake:{" "}
          <span className="font-semibold text-purple-700">
            Year(s) {eligibleAcademicYears.join(", ")}
          </span>
        </div>
      </div>

      {/* Top Metrics Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {/* Total Applications */}
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Users className="h-4 w-4 text-purple-600" />
            Total
          </div>
          <div className="mt-1.5 text-xl font-bold text-foreground">
            {totalApps}
          </div>
        </div>

        {/* Pending Action */}
        <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
            <Clock className="h-4 w-4 text-amber-600" />
            Pending Action
          </div>
          <div className="mt-1.5 text-xl font-bold text-amber-900">
            {pendingCount}
          </div>
        </div>

        {/* Needs Information */}
        <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
            <HelpCircle className="h-4 w-4 text-blue-600" />
            Needs Info
          </div>
          <div className="mt-1.5 text-xl font-bold text-blue-900">
            {needsInfoCount}
          </div>
        </div>

        {/* Accepted */}
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3.5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Accepted
          </div>
          <div className="mt-1.5 text-xl font-bold text-emerald-900">
            {acceptedCount}
          </div>
        </div>

        {/* Declined */}
        <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3.5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-700">
            <XCircle className="h-4 w-4 text-rose-600" />
            Declined
          </div>
          <div className="mt-1.5 text-xl font-bold text-rose-900">
            {declinedCount}
          </div>
        </div>

        {/* Flagged / Ineligible */}
        <div className="rounded-xl border border-border bg-muted p-3.5 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Flagged
          </div>
          <div className="mt-1.5 text-xl font-bold text-foreground">
            {flaggedCount}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
        {/* Search Input */}
        <div className="relative min-w-[260px] flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by applicant, institution, or programme..."
            className="w-full rounded-xl border border-border py-2 pr-4 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-500 focus:outline-hidden"
          />
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Status select */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground focus:border-purple-500 focus:outline-hidden"
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Action (Submitted + Review)</option>
            <option value="submitted">Submitted Only</option>
            <option value="under_review">Under Review Only</option>
            <option value="needs_information">Needs Information</option>
            <option value="accepted">Accepted</option>
            <option value="declined">Declined</option>
            <option value="draft">Draft (D07 Gated)</option>
            <option value="withdrawn">Withdrawn</option>
          </select>

          {/* Academic Year select */}
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground focus:border-purple-500 focus:outline-hidden"
            aria-label="Filter by academic year"
          >
            <option value="all">All Academic Years</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
            <option value="5">Year 5</option>
          </select>

          {/* Conflict filter button */}
          <button
            type="button"
            onClick={() => setOnlyConflicts(!onlyConflicts)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
              onlyConflicts
                ? "border-rose-300 bg-rose-50 font-semibold text-rose-700"
                : "border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Flagged Only</span>
          </button>
        </div>
      </div>

      {/* Applications List */}
      {filteredApps.length === 0 ? (
        <EmptyState
          title="No applications found"
          description={
            searchQuery || selectedStatus !== "all" || selectedYear !== "all"
              ? "No applications matched your active filter criteria."
              : `There are currently no admission applications submitted for ${cohortCode}.`
          }
        />
      ) : (
        <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          {filteredApps.map((app) => {
            const isSelf = currentUserId === app.applicant_id;
            const isActionable =
              canDecide &&
              !isSelf &&
              ["submitted", "under_review"].includes(app.status);

            return (
              <div
                key={app.id}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/70 sm:flex-row sm:items-center sm:justify-between"
              >
                {/* Left: Applicant Information */}
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-100 font-bold text-purple-700">
                    {app.applicant_avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={app.applicant_avatar_url}
                        alt={app.applicant_name}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      app.applicant_name.charAt(0).toUpperCase()
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-foreground">
                        {app.applicant_name}
                      </span>
                      {app.applicant_display_name && (
                        <span className="text-xs text-muted-foreground">
                          (@{app.applicant_display_name})
                        </span>
                      )}
                      {isSelf && (
                        <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          Your Application (Recused)
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Building className="h-3 w-3" />
                        {app.institution_name || "Unknown Institution"}
                      </span>
                      {app.programme_of_study && (
                        <span className="flex items-center gap-1">
                          <GraduationCap className="h-3 w-3" />
                          {app.programme_of_study}
                        </span>
                      )}
                      <span>
                        {app.submitted_at
                          ? `Submitted on ${new Date(app.submitted_at).toLocaleDateString()}`
                          : "Draft (D07 Gated)"}
                      </span>
                    </div>

                    {/* Conflict or duplicate warning badge */}
                    {app.has_conflict_or_duplicate && app.conflict_details && (
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        <span>{app.conflict_details}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Badges & Action */}
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {/* Intake Year Badge */}
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      app.is_academic_year_eligible
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                    }`}
                  >
                    Year {app.academic_year}{" "}
                    {app.is_academic_year_eligible ? "" : "(Ineligible)"}
                  </span>

                  {/* Status Badge */}
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${
                      app.status === "accepted"
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : app.status === "declined"
                          ? "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                          : app.status === "needs_information"
                            ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                            : app.status === "under_review"
                              ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                              : app.status === "draft"
                                ? "bg-gray-100 text-foreground ring-1 ring-gray-200"
                                : "bg-purple-50 text-purple-700 ring-1 ring-purple-200"
                    }`}
                  >
                    {app.status === "accepted" && (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    {app.status === "declined" && (
                      <XCircle className="h-3 w-3" />
                    )}
                    {app.status === "needs_information" && (
                      <HelpCircle className="h-3 w-3" />
                    )}
                    {app.status === "under_review" && (
                      <Clock className="h-3 w-3" />
                    )}
                    {app.status.replace("_", " ")}
                  </span>

                  {/* Review Action Button */}
                  <button
                    type="button"
                    onClick={() => setReviewingApp(app)}
                    className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-card hover:border-purple-300 hover:bg-purple-50 hover:text-purple-700"
                  >
                    <span>
                      {isActionable ? "Review & Decide" : "View Record"}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Decision Dialog Modal */}
      {reviewingApp && (
        <AdmissionsDecisionDialog
          application={reviewingApp}
          isOpen={Boolean(reviewingApp)}
          onClose={() => setReviewingApp(null)}
          onSuccess={handleDecisionSuccess}
          currentUserId={currentUserId}
          canDecide={canDecide}
        />
      )}
    </div>
  );
}
