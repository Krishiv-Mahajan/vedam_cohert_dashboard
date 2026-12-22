"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  CheckCircle2,
  Clock,
  Award,
  BookOpen,
  ChevronRight,
  Filter,
  GraduationCap,
  Sparkles,
} from "lucide-react";
import type {
  StaffDiagnosticItem,
  CohortDiagnosticsSummary,
  ReadinessPathway,
} from "../types/onboarding";
import { DiagnosticReviewDialog } from "./diagnostic-review-dialog";
import { EmptyState } from "@/components/shared/EmptyState";

interface DiagnosticAssessmentDeskProps {
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  diagnostics: StaffDiagnosticItem[];
  summary: CohortDiagnosticsSummary;
  canAssess?: boolean;
  currentUserId?: string | null;
}

export function DiagnosticAssessmentDesk({
  cohortCode,
  cohortName,
  diagnostics,
  canAssess = true,
  currentUserId,
}: DiagnosticAssessmentDeskProps) {
  const router = useRouter();
  const [overrides, setOverrides] = useState<
    Map<string, Partial<StaffDiagnosticItem>>
  >(new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatus, setSelectedStatus] = useState<
    "all" | "pending" | "assessed" | "draft"
  >("pending");
  const [selectedPathway, setSelectedPathway] = useState<
    "all" | "foundation" | "accelerated"
  >("all");
  const [selectedDiagnostic, setSelectedDiagnostic] =
    useState<StaffDiagnosticItem | null>(null);

  // Derive merged items without setState in effect
  const items = useMemo(() => {
    return diagnostics.map((d) => {
      const override = overrides.get(d.id);
      return override ? ({ ...d, ...override } as StaffDiagnosticItem) : d;
    });
  }, [diagnostics, overrides]);

  // Dynamic metrics derived from items
  const summary = useMemo(() => {
    return {
      total: items.length,
      pending: items.filter((d) => d.status === "submitted").length,
      assessed: items.filter((d) => d.status === "assessed").length,
      draft: items.filter((d) => d.status === "draft").length,
      foundationCount: items.filter(
        (d) =>
          d.recommended_pathway === "foundation" ||
          d.current_pathway?.pathway === "foundation",
      ).length,
      acceleratedCount: items.filter(
        (d) =>
          d.recommended_pathway === "accelerated" ||
          d.current_pathway?.pathway === "accelerated",
      ).length,
    };
  }, [items]);

  // Filtered list
  const filteredDiagnostics = useMemo(() => {
    return items.filter((d) => {
      // 1. Status Filter
      if (selectedStatus === "pending") {
        if (d.status !== "submitted") return false;
      } else if (selectedStatus !== "all" && d.status !== selectedStatus) {
        return false;
      }

      // 2. Pathway Filter
      if (selectedPathway !== "all") {
        const activeOrRecommended =
          d.recommended_pathway || d.current_pathway?.pathway;
        if (activeOrRecommended !== selectedPathway) return false;
      }

      // 3. Search Filter
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim();
        const studentName = (
          d.member.profile?.display_name || ""
        ).toLowerCase();
        const studentEmail = (
          d.member.profile?.primary_email || ""
        ).toLowerCase();
        const githubUser = (
          d.member.profile?.github_username || ""
        ).toLowerCase();

        if (
          !studentName.includes(q) &&
          !studentEmail.includes(q) &&
          !githubUser.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [items, selectedStatus, selectedPathway, searchQuery]);

  // Handle Assessment Success Callback
  const handleAssessmentSuccess = (updated: {
    attemptId: string;
    pathway: ReadinessPathway;
    feedback: string;
    reattemptPlan?: string | null;
  }) => {
    setOverrides((prev) => {
      const next = new Map(prev);
      next.set(updated.attemptId, {
        status: "assessed",
        recommended_pathway: updated.pathway,
        feedback: updated.feedback,
        reattempt_plan: updated.reattemptPlan || null,
        assessed_at: new Date().toISOString(),
        assessed_by: currentUserId || "staff",
        current_pathway: {
          id: `pathway_${Date.now()}`,
          pathway: updated.pathway,
          reason: `Diagnostic assessment review: ${updated.pathway}`,
          started_at: new Date().toISOString(),
        },
      });
      return next;
    });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Context */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-800">
              W13
            </span>
            <h2 className="text-lg font-bold text-foreground">
              Onboarding Diagnostic Assessment Desk
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Review student onboarding diagnostic practicals, evaluate technical
            evidence, and assign readiness pathways for{" "}
            <strong>
              {cohortCode} ({cohortName})
            </strong>
            .
          </p>
        </div>

        {!canAssess && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800">
            Read-only desk view (Curriculum Lead grant required to assess)
          </div>
        )}
      </div>

      {/* Summary Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {/* Total Attempts */}
        <div className="rounded-2xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Total Attempts</span>
            <GraduationCap className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-foreground">
            {summary.total}
          </p>
          <span className="text-[10px] text-muted-foreground">
            Across all onboarding members
          </span>
        </div>

        {/* Pending Assessment (Highlight) */}
        <div
          onClick={() => setSelectedStatus("pending")}
          className={`cursor-pointer rounded-2xl border p-4 shadow-card transition-all ${
            selectedStatus === "pending"
              ? "border-amber-400 bg-amber-50/60 ring-2 ring-amber-300"
              : "border-border bg-card hover:border-amber-300"
          }`}
        >
          <div className="flex items-center justify-between text-amber-700">
            <span className="text-xs font-bold">Pending Review</span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-900">
            {summary.pending}
          </p>
          <span className="text-[10px] font-semibold text-amber-700">
            Needs staff evaluation
          </span>
        </div>

        {/* Assessed */}
        <div
          onClick={() => setSelectedStatus("assessed")}
          className={`cursor-pointer rounded-2xl border p-4 shadow-card transition-all ${
            selectedStatus === "assessed"
              ? "border-emerald-400 bg-emerald-50/60 ring-2 ring-emerald-300"
              : "border-border bg-card hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-xs font-bold">Assessed</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-900">
            {summary.assessed}
          </p>
          <span className="text-[10px] text-emerald-700">Pathway assigned</span>
        </div>

        {/* Foundation Pathway */}
        <div
          onClick={() => {
            setSelectedPathway("foundation");
            setSelectedStatus("all");
          }}
          className={`cursor-pointer rounded-2xl border p-4 shadow-card transition-all ${
            selectedPathway === "foundation"
              ? "border-blue-400 bg-blue-50/60 ring-2 ring-blue-300"
              : "border-border bg-card hover:border-blue-300"
          }`}
        >
          <div className="flex items-center justify-between text-blue-700">
            <span className="text-xs font-bold">Foundation</span>
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-blue-900">
            {summary.foundationCount}
          </p>
          <span className="text-[10px] text-blue-700">
            Guided syntax &amp; Git
          </span>
        </div>

        {/* Accelerated Pathway */}
        <div
          onClick={() => {
            setSelectedPathway("accelerated");
            setSelectedStatus("all");
          }}
          className={`cursor-pointer rounded-2xl border p-4 shadow-card transition-all ${
            selectedPathway === "accelerated"
              ? "border-purple-400 bg-purple-50/60 ring-2 ring-purple-300"
              : "border-border bg-card hover:border-purple-300"
          }`}
        >
          <div className="flex items-center justify-between text-purple-700">
            <span className="text-xs font-bold">Accelerated</span>
            <Sparkles className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-purple-900">
            {summary.acceleratedCount}
          </p>
          <span className="text-[10px] text-purple-700">
            Track mission velocity
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-card">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Search Box */}
          <div className="relative max-w-md flex-1">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student by name, email, or GitHub handle..."
              className="w-full rounded-xl border border-border bg-card py-2 pr-8 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600 focus:outline-hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground hover:text-muted-foreground"
              >
                ×
              </button>
            )}
          </div>

          {/* Filter Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Status Segmented Buttons */}
            <div className="flex items-center rounded-xl bg-gray-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => setSelectedStatus("pending")}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  selectedStatus === "pending"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Pending ({summary.pending})
              </button>
              <button
                type="button"
                onClick={() => setSelectedStatus("assessed")}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  selectedStatus === "assessed"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Assessed ({summary.assessed})
              </button>
              <button
                type="button"
                onClick={() => setSelectedStatus("draft")}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  selectedStatus === "draft"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Drafts ({summary.draft})
              </button>
              <button
                type="button"
                onClick={() => setSelectedStatus("all")}
                className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${
                  selectedStatus === "all"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All ({summary.total})
              </button>
            </div>

            {/* Pathway Filter Dropdown */}
            <div className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs">
              <Filter className="h-3.5 w-3.5 text-muted-foreground" />
              <select
                value={selectedPathway}
                onChange={(e) =>
                  setSelectedPathway(
                    e.target.value as "all" | "foundation" | "accelerated",
                  )
                }
                className="bg-transparent text-xs font-medium text-foreground focus:outline-hidden"
              >
                <option value="all">All Pathways</option>
                <option value="foundation">Foundation Only</option>
                <option value="accelerated">Accelerated Only</option>
              </select>
            </div>
          </div>
        </div>

        {/* Result Count and Active Filters */}
        <div className="flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
          <span>
            Showing <strong>{filteredDiagnostics.length}</strong> of{" "}
            <strong>{items.length}</strong> attempts
          </span>
          {(searchQuery ||
            selectedStatus !== "all" ||
            selectedPathway !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedStatus("all");
                setSelectedPathway("all");
              }}
              className="font-semibold text-purple-700 hover:text-purple-900"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Submissions Inbox List */}
      {filteredDiagnostics.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No diagnostic attempts found"
          description={
            searchQuery || selectedStatus !== "all" || selectedPathway !== "all"
              ? "No student submissions matched your active search or filter criteria. Try clearing filters to see all attempts."
              : "No diagnostic practical submissions have been recorded for this cohort yet. Submissions will appear here once students submit their practical evidence."
          }
          action={
            (searchQuery ||
              selectedStatus !== "all" ||
              selectedPathway !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedStatus("all");
                  setSelectedPathway("all");
                }}
                className="rounded-xl bg-purple-700 px-4 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-purple-800"
              >
                Clear Filters
              </button>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <div className="divide-y divide-gray-100">
            {filteredDiagnostics.map((diagnostic) => {
              const studentName =
                diagnostic.member.profile?.display_name ||
                diagnostic.member.profile?.primary_email.split("@")[0] ||
                "Student";
              const studentEmail =
                diagnostic.member.profile?.primary_email || "No email";
              const githubUser = diagnostic.member.profile?.github_username;

              const isPending = diagnostic.status === "submitted";
              const isAssessed = diagnostic.status === "assessed";
              const isSelf = currentUserId === diagnostic.member.user_id;

              const submissionDate = diagnostic.submitted_at
                ? new Date(diagnostic.submitted_at).toLocaleDateString(
                    "en-IN",
                    {
                      timeZone: "Asia/Kolkata",
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    },
                  )
                : null;

              const assignedPathway =
                diagnostic.recommended_pathway ||
                diagnostic.current_pathway?.pathway;

              return (
                <div
                  key={diagnostic.id}
                  onClick={() => setSelectedDiagnostic(diagnostic)}
                  className={`flex cursor-pointer flex-col justify-between gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:p-5 ${
                    isPending
                      ? "bg-amber-50/20 hover:bg-amber-50/50"
                      : "hover:bg-muted/80"
                  }`}
                >
                  {/* Student & Submission Details */}
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-sm font-bold text-purple-700">
                      {studentName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-bold text-foreground">
                          {studentName}
                        </span>
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          Attempt #{diagnostic.attempt_number}
                        </span>
                        {isSelf && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            You (Learner)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 truncate text-xs text-muted-foreground">
                        <span>{studentEmail}</span>
                        {githubUser && <span>· @{githubUser}</span>}
                        {submissionDate && (
                          <span>· Submitted {submissionDate}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Badges & Action CTA */}
                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    {/* Status Badge */}
                    <div>
                      {isPending && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100/80 px-2.5 py-1 text-xs font-bold text-amber-800">
                          <Clock className="h-3.5 w-3.5" />
                          Pending Review
                        </span>
                      )}
                      {isAssessed && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100/80 px-2.5 py-1 text-xs font-bold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Assessed
                        </span>
                      )}
                      {diagnostic.status === "draft" && (
                        <span className="rounded-full border border-border bg-gray-100 px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                          Draft
                        </span>
                      )}
                    </div>

                    {/* Pathway Badge */}
                    {assignedPathway && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tracking-wide uppercase ${
                          assignedPathway === "accelerated"
                            ? "border border-purple-200 bg-purple-100 text-purple-900"
                            : "border border-blue-200 bg-blue-100 text-blue-900"
                        }`}
                      >
                        <Award className="h-3 w-3" />
                        {assignedPathway}
                      </span>
                    )}

                    {/* Action Button */}
                    <div className="flex items-center gap-1">
                      {isPending && canAssess && !isSelf ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDiagnostic(diagnostic);
                          }}
                          className="rounded-xl bg-purple-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-card transition-colors hover:bg-purple-800"
                        >
                          Review &amp; Assess
                        </button>
                      ) : (
                        <span className="flex items-center text-xs font-medium text-muted-foreground group-hover:text-foreground">
                          View
                          <ChevronRight className="ml-0.5 h-4 w-4" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Diagnostic Review & Assessment Dialog */}
      {selectedDiagnostic && (
        <DiagnosticReviewDialog
          key={selectedDiagnostic.id}
          diagnostic={selectedDiagnostic}
          cohortCode={cohortCode}
          cohortName={cohortName}
          isOpen={Boolean(selectedDiagnostic)}
          onClose={() => setSelectedDiagnostic(null)}
          onSuccess={handleAssessmentSuccess}
          currentUserId={currentUserId}
          canAssess={canAssess}
        />
      )}
    </div>
  );
}
