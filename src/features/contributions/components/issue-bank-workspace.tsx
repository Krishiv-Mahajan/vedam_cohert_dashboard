"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  GitBranch,
  Info,
  Loader2,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/shared";
import { cn } from "@/lib/utils";
import { releaseIssueClaimAction } from "../actions/release-issue-claim";
import {
  ISSUE_BANK_LIMIT,
  ISSUE_TRACK_UNTRACKED,
  MISSION_DIFFICULTIES,
  REPOSITORY_CATEGORIES,
  getIssueTrackBadgeLabel,
  getRepositoryEligibilityMeta,
  isIssueAvailableToClaim,
  matchesTrackFilter,
  safeGitHubUrl,
  type ClaimAvailabilityFilter,
  type CuratedIssueItem,
  type IssueBankData,
  type IssueClaimPolicyState,
} from "../types/issues";
import { ClaimIssueDialog } from "./claim-issue-dialog";
import {
  RepositoryEligibilityBadge,
  formatEligibilityDate,
} from "./repository-eligibility-badge";

interface IssueBankWorkspaceProps {
  initialData: IssueBankData;
  initialStatusFilter?: ClaimAvailabilityFilter;
}

function getPolicyPausedCopy(claimPolicy: IssueClaimPolicyState): {
  headline: string;
  body: string;
  ctaHint: string;
  isError: boolean;
} {
  switch (claimPolicy.status) {
    case "query_error":
      return {
        headline: "Claim availability could not be verified",
        body: "We could not confirm the active issue_claims policy configuration right now. You can browse curated issues normally or refresh the page to retry.",
        ctaHint:
          "Claim availability could not be verified. Refresh to try again.",
        isError: true,
      };
    case "unresolved":
      return {
        headline: "Local claiming paused — Governance resolution pending",
        body: "Governance has marked the issue_claims duration for resolution. You can browse curated issues and open upstream GitHub links normally while claim duration is finalized.",
        ctaHint:
          "Claiming is paused while Governance resolves the issue_claims duration policy.",
        isError: false,
      };
    case "invalid_value":
      return {
        headline: "Local claiming paused — invalid issue_claims configuration",
        body: "The active issue_claims policy does not specify a valid positive claim_days duration. You can continue browsing curated issues and upstream links.",
        ctaHint:
          "Claiming is paused until Governance approves a valid positive claim_days duration.",
        isError: false,
      };
    default:
      return {
        headline: "Local claiming paused — awaiting Governance policy approval",
        body: "You can browse curated issues, inspect repository eligibility, and open upstream GitHub links normally. Local claiming activates automatically once Council approves the issue_claims duration policy.",
        ctaHint:
          "Claiming is paused awaiting Governance issue_claims policy approval.",
        isError: false,
      };
  }
}

function getStudentRewardSummary(issue: CuratedIssueItem): {
  earns: boolean;
  line: string;
} {
  if (issue.repository.isArchived || issue.repository.isDeleted) {
    return {
      earns: false,
      line: "No rewards — this repository is archived or removed.",
    };
  }
  switch (issue.repository.category) {
    case "verified":
      return {
        earns: true,
        line: "Earns rewards when your PR is merged and verified.",
      };
    case "practice":
      return {
        earns: false,
        line: "Practice only, no rewards — use this to build skills.",
      };
    case "listed":
      return {
        earns: false,
        line: "Listed only — does not earn rewards until verified by staff.",
      };
    default:
      return {
        earns: false,
        line: "Not yet reviewed — does not earn rewards until verified by staff.",
      };
  }
}

const STUDENT_CATEGORY_LABELS: Record<string, string> = {
  verified: "Earns rewards",
  practice: "Practice only, no rewards",
  listed: "Listed (no rewards yet)",
};

export function IssueBankWorkspace({
  initialData,
  initialStatusFilter = "open_available",
}: IssueBankWorkspaceProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState("all");
  const [repoFilter, setRepoFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] =
    useState<ClaimAvailabilityFilter>(initialStatusFilter);
  const [filtersExpanded, setFiltersExpanded] = useState(
    initialStatusFilter !== "open_available",
  );

  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(
    initialData.issues[0]?.id ?? null,
  );
  const [claimingIssue, setClaimingIssue] = useState<CuratedIssueItem | null>(
    null,
  );
  const [actionFeedback, setActionFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isUpdatingClaim, startTransition] = useTransition();

  const { claimPolicy, truncated } = initialData;
  const claimDurationDays =
    claimPolicy.status === "active" ? claimPolicy.claimDays : null;

  const filteredIssues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialData.issues.filter((issue) => {
      if (q) {
        const haystack =
          `${issue.title} ${issue.repository.fullName} #${issue.githubIssueNumber} ${issue.scopeNotes ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (!matchesTrackFilter(issue.trackId, trackFilter)) return false;
      if (difficultyFilter !== "all" && issue.difficulty !== difficultyFilter) {
        return false;
      }
      if (repoFilter !== "all" && issue.repositoryId !== repoFilter) {
        return false;
      }
      if (categoryFilter !== "all") {
        if (categoryFilter === "unclassified") {
          if (issue.repository.category !== null) return false;
        } else if (issue.repository.category !== categoryFilter) {
          return false;
        }
      }
      if (statusFilter === "open_available") {
        if (!isIssueAvailableToClaim(issue)) return false;
      } else if (statusFilter === "my_claims") {
        if (
          issue.claimState !== "active_mine" &&
          issue.claimState !== "completed_mine"
        ) {
          return false;
        }
      } else if (statusFilter === "stale_reclaimable") {
        if (issue.claimState !== "stale_reclaimable") return false;
      } else if (statusFilter === "closed_or_stale") {
        if (issue.status === "open") return false;
      }
      return true;
    });
  }, [
    initialData.issues,
    searchQuery,
    trackFilter,
    difficultyFilter,
    repoFilter,
    categoryFilter,
    statusFilter,
  ]);

  const selectedIssue =
    filteredIssues.find((i) => i.id === selectedIssueId) ??
    filteredIssues[0] ??
    null;

  const hasActiveFilters =
    searchQuery.trim() !== "" ||
    trackFilter !== "all" ||
    difficultyFilter !== "all" ||
    repoFilter !== "all" ||
    categoryFilter !== "all" ||
    statusFilter !== "open_available";

  const resetFilters = () => {
    setSearchQuery("");
    setTrackFilter("all");
    setDifficultyFilter("all");
    setRepoFilter("all");
    setCategoryFilter("all");
    setStatusFilter("open_available");
  };

  const handleReleaseOrComplete = (
    claimId: string,
    targetStatus: "released" | "completed",
  ) => {
    setActionFeedback(null);
    startTransition(async () => {
      const result = await releaseIssueClaimAction({
        claimId,
        status: targetStatus,
      });
      if (result.ok) {
        setActionFeedback({
          type: "success",
          message:
            targetStatus === "completed"
              ? "Your local claim has been marked completed."
              : "Your local claim has been released for other cohort members.",
        });
        router.refresh();
      } else {
        setActionFeedback({
          type: "error",
          message: result.message,
        });
      }
    });
  };

  if (initialData.error) {
    return (
      <ErrorState
        title="Unable to load Issue Bank"
        message={initialData.error}
        onRetry={() => router.refresh()}
      />
    );
  }

  const pausedCopy =
    claimPolicy.status === "active" ? null : getPolicyPausedCopy(claimPolicy);

  return (
    <div className="space-y-6">
      {/* Coordination & Policy Banners */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
          <Info
            className="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="text-xs leading-relaxed text-muted-foreground">
            <p className="font-semibold text-foreground">
              Local coordination only — respect upstream maintainer etiquette
            </p>
            <p className="mt-0.5">
              Recording work intent here helps cohort peers avoid overlapping
              PRs. It is <strong>not</strong> an upstream GitHub assignment.
              {claimDurationDays && (
                <span>
                  {" "}
                  Active claims expire automatically after{" "}
                  <strong>{claimDurationDays} days</strong>.
                </span>
              )}
            </p>
          </div>
        </div>

        {pausedCopy ? (
          <div
            role={pausedCopy.isError ? "alert" : "status"}
            className={cn(
              "flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed",
              pausedCopy.isError
                ? "border-destructive/30 bg-destructive/5 text-destructive"
                : "border-amber-300 bg-amber-50/90 text-amber-950",
            )}
          >
            <ShieldAlert
              className={cn(
                "mt-0.5 size-4 shrink-0",
                pausedCopy.isError ? "text-destructive" : "text-amber-700",
              )}
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">{pausedCopy.headline}</p>
              <p className="mt-0.5">{pausedCopy.body}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-emerald-950">
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Repository eligibility is checked at PR merge time
              </p>
              <p className="mt-0.5">
                Practice issues are learning-only and never earn VC. Verified
                repositories show their effective start timestamp; displaying an
                issue never guarantees an award.
              </p>
            </div>
          </div>
        )}
      </div>

      {truncated && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950"
        >
          Showing the top {ISSUE_BANK_LIMIT} curated issues (open issues
          prioritized first). Search and filters apply to this loaded set.
        </div>
      )}

      {actionFeedback && (
        <div
          role={actionFeedback.type === "error" ? "alert" : "status"}
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium",
            actionFeedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-destructive/30 bg-destructive/5 text-destructive",
          )}
        >
          <span>{actionFeedback.message}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <section
        aria-label="Filter curated issues"
        className="rounded-2xl border border-border bg-card p-4 shadow-card"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1">
            <label htmlFor="issue-search" className="sr-only">
              Search issues
            </label>
            <Search
              className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="issue-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, repo, #..."
              className="w-full rounded-xl border border-input bg-background py-2 pr-3 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/30 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {filteredIssues.length} of {initialData.issues.length} issues
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFiltersExpanded((prev) => !prev)}
              aria-expanded={filtersExpanded}
              className="h-8 gap-1.5 text-xs"
            >
              <Filter className="size-3.5 text-primary" aria-hidden="true" />
              <span>Filters</span>
            </Button>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="h-8 px-2 text-xs"
              >
                <RotateCcw className="mr-1 size-3" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {filtersExpanded && (
          <div className="mt-3 grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="filter-track" className="sr-only">
                Filter by track
              </label>
              <select
                id="filter-track"
                value={trackFilter}
                onChange={(e) => setTrackFilter(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All tracks</option>
                <option value={ISSUE_TRACK_UNTRACKED}>
                  General / Untracked
                </option>
                {initialData.tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-difficulty" className="sr-only">
                Filter by difficulty
              </label>
              <select
                id="filter-difficulty"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All difficulties</option>
                {MISSION_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d.charAt(0).toUpperCase() + d.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-repo" className="sr-only">
                Filter by repository
              </label>
              <select
                id="filter-repo"
                value={repoFilter}
                onChange={(e) => setRepoFilter(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All repositories</option>
                {initialData.repositories.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter-category" className="sr-only">
                Filter by reward eligibility
              </label>
              <select
                id="filter-category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="all">All reward types</option>
                {REPOSITORY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {STUDENT_CATEGORY_LABELS[cat] ??
                      getRepositoryEligibilityMeta(cat).label}
                  </option>
                ))}
                <option value="unclassified">Not yet reviewed</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-status" className="sr-only">
                Filter by claim and issue status
              </label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as ClaimAvailabilityFilter)
                }
                className="w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground"
              >
                <option value="open_available">Open &amp; available</option>
                <option value="all">All statuses</option>
                <option value="my_claims">
                  My claims (active &amp; completed)
                </option>
                <option value="stale_reclaimable">Stale (reclaimable)</option>
                <option value="closed_or_stale">Closed or stale issues</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* Main Content */}
      {initialData.issues.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No curated issues published yet"
          description="Track and technical leads have not published curated contribution opportunities yet. Check back soon or continue your daily learning roadmap."
        />
      ) : filteredIssues.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No issues match these filters"
          description="Try broadening your track, repository category, or availability filters."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetFilters}
            >
              Reset all filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Issue List */}
          <div className="space-y-3 lg:col-span-5">
            {filteredIssues.map((issue) => {
              const isSelected = selectedIssue?.id === issue.id;
              return (
                <button
                  key={issue.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedIssueId(issue.id)}
                  className={cn(
                    "w-full rounded-2xl border p-4 text-left transition-all",
                    isSelected
                      ? "border-primary bg-card ring-1 shadow-card-hover ring-primary/30"
                      : "border-border bg-card/90 shadow-card hover:border-primary/40",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="font-mono font-medium text-foreground">
                      {issue.repository.fullName} #{issue.githubIssueNumber}
                    </span>
                    <IssueStatusPill status={issue.status} />
                  </div>

                  <h3 className="mt-1.5 font-heading text-sm font-bold text-foreground">
                    {issue.title}
                  </h3>

                  <div className="mt-2.5 space-y-1.5">
                    <RepositoryEligibilityBadge
                      category={issue.repository.category}
                      effectiveFrom={issue.repository.eligibilityEffectiveFrom}
                      isArchived={issue.repository.isArchived}
                      isDeleted={issue.repository.isDeleted}
                    />
                    {(() => {
                      const rewardSummary = getStudentRewardSummary(issue);
                      return (
                        <p
                          className={cn(
                            "text-[11px] font-medium",
                            rewardSummary.earns
                              ? "text-emerald-800"
                              : "text-muted-foreground",
                          )}
                        >
                          {rewardSummary.line}
                        </p>
                      );
                    })()}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 font-medium",
                          issue.trackName
                            ? "bg-secondary text-secondary-foreground"
                            : "border border-dashed border-border bg-background text-muted-foreground",
                        )}
                      >
                        {getIssueTrackBadgeLabel(issue.trackName)}
                      </span>
                      {issue.difficulty && (
                        <span className="rounded-md bg-muted px-2 py-0.5 font-medium text-foreground capitalize">
                          {issue.difficulty}
                        </span>
                      )}
                    </div>
                    <ClaimStatePill issue={issue} />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Issue Detail Panel */}
          <div className="lg:col-span-7">
            {selectedIssue && (
              <IssueDetailCard
                issue={selectedIssue}
                hasActiveMembership={initialData.hasActiveMembership}
                claimPolicy={claimPolicy}
                isUpdatingClaim={isUpdatingClaim}
                onOpenClaimDialog={() => setClaimingIssue(selectedIssue)}
                onReleaseOrComplete={handleReleaseOrComplete}
              />
            )}
          </div>
        </div>
      )}

      <ClaimIssueDialog
        key={claimingIssue?.id ?? "closed"}
        issue={claimingIssue}
        claimDurationDays={claimDurationDays}
        onClose={() => setClaimingIssue(null)}
        onClaimed={() => {
          setClaimingIssue(null);
          setActionFeedback({
            type: "success",
            message:
              "Local work intent recorded. Check upstream GitHub rules before opening your pull request.",
          });
          router.refresh();
        }}
      />
    </div>
  );
}

function IssueStatusPill({ status }: { status: CuratedIssueItem["status"] }) {
  const styles =
    status === "open"
      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
      : status === "stale"
        ? "bg-amber-50 text-amber-800 border-amber-200"
        : "bg-muted text-muted-foreground border-border";

  return (
    <span
      className={cn(
        "rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
        styles,
      )}
    >
      {status}
    </span>
  );
}

function ClaimStatePill({ issue }: { issue: CuratedIssueItem }) {
  switch (issue.claimState) {
    case "active_mine":
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-primary">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          Claimed by you
        </span>
      );
    case "active_other":
      return (
        <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
          <Clock className="size-3.5" aria-hidden="true" />
          Claimed by peer
        </span>
      );
    case "completed_mine":
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          Completed by you
        </span>
      );
    case "completed_other":
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
          <CheckCircle2 className="size-3.5" aria-hidden="true" />
          Completed
        </span>
      );
    case "stale_reclaimable":
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
          <AlertTriangle className="size-3.5" aria-hidden="true" />
          Stale claim · Reclaimable
        </span>
      );
    default:
      return <span className="text-muted-foreground">Unclaimed</span>;
  }
}

interface IssueDetailCardProps {
  issue: CuratedIssueItem;
  hasActiveMembership: boolean;
  claimPolicy: IssueClaimPolicyState;
  isUpdatingClaim: boolean;
  onOpenClaimDialog: () => void;
  onReleaseOrComplete: (
    claimId: string,
    targetStatus: "released" | "completed",
  ) => void;
}

function IssueDetailCard({
  issue,
  hasActiveMembership,
  claimPolicy,
  isUpdatingClaim,
  onOpenClaimDialog,
  onReleaseOrComplete,
}: IssueDetailCardProps) {
  const [pendingAction, setPendingAction] = useState<{
    claimId: string;
    status: "released" | "completed";
  } | null>(null);
  const eligibility = getRepositoryEligibilityMeta(issue.repository.category);
  const repoBlocked = issue.repository.isArchived || issue.repository.isDeleted;
  const isCompleted =
    issue.claimState === "completed_mine" ||
    issue.claimState === "completed_other";
  const canClaimStatewise =
    hasActiveMembership && isIssueAvailableToClaim(issue);
  const activePendingAction =
    pendingAction && pendingAction.claimId === issue.activeClaim?.id
      ? pendingAction
      : null;

  const safeIssueUrl = safeGitHubUrl(issue.htmlUrl);
  const pausedCopy =
    claimPolicy.status === "active" ? null : getPolicyPausedCopy(claimPolicy);

  return (
    <article className="sticky top-20 rounded-2xl border border-border bg-card p-6 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-muted-foreground">
            {issue.repository.fullName} #{issue.githubIssueNumber}
          </p>
          <h2 className="mt-1 font-heading text-xl font-bold text-foreground">
            {issue.title}
          </h2>
        </div>
        <IssueStatusPill status={issue.status} />
      </div>

      <div className="mt-3">
        <RepositoryEligibilityBadge
          category={issue.repository.category}
          effectiveFrom={issue.repository.eligibilityEffectiveFrom}
          isArchived={issue.repository.isArchived}
          isDeleted={issue.repository.isDeleted}
        />
      </div>

      {/* Explicit non-promissory reward/eligibility notice (R11.1 & R11.2) */}
      <div
        className={cn(
          "mt-4 rounded-xl border p-3.5 text-xs leading-relaxed",
          issue.repository.category === "verified"
            ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
            : "border-border bg-muted/60 text-foreground",
        )}
      >
        <p className="font-semibold">
          Repository Eligibility ({eligibility.label})
        </p>
        <p className="mt-1 opacity-90">{eligibility.rewardNotice}</p>
        {issue.repository.eligibilityEffectiveFrom && (
          <p className="mt-1 text-[11px] opacity-80">
            Current classification effective since:{" "}
            <strong>
              {formatEligibilityDate(issue.repository.eligibilityEffectiveFrom)}
            </strong>
          </p>
        )}
      </div>

      {/* Local Claim State Box */}
      <div className="mt-4 rounded-xl border border-border bg-background/70 p-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-foreground">
            Local Cohort Claim Status
          </span>
          <ClaimStatePill issue={issue} />
        </div>

        {issue.activeClaim && issue.claimState === "active_mine" && (
          <div className="mt-2 space-y-2 text-muted-foreground">
            <p>
              Expires on{" "}
              <strong className="text-foreground">
                {formatEligibilityDate(issue.activeClaim.expiresAt)}
              </strong>
              .
              {issue.activeClaim.note && (
                <span> Note: &ldquo;{issue.activeClaim.note}&rdquo;</span>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isUpdatingClaim}
                onClick={() =>
                  setPendingAction({
                    claimId: issue.activeClaim!.id,
                    status: "released",
                  })
                }
              >
                Release Claim
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isUpdatingClaim}
                onClick={() =>
                  setPendingAction({
                    claimId: issue.activeClaim!.id,
                    status: "completed",
                  })
                }
              >
                Mark Completed
              </Button>
            </div>
            {activePendingAction && (
              <div
                role="alertdialog"
                aria-label={
                  activePendingAction.status === "completed"
                    ? "Confirm marking claim completed"
                    : "Confirm releasing claim"
                }
                className="mt-2 space-y-2 rounded-lg border border-amber-300 bg-amber-50/90 p-3 text-amber-950"
              >
                <p>
                  {activePendingAction.status === "completed"
                    ? "Mark this claim completed? This ends your claim and marks the issue as finished in the Issue Bank. This cannot be undone."
                    : "Release this claim? Other cohort members will be able to claim this issue."}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isUpdatingClaim}
                    onClick={() => setPendingAction(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isUpdatingClaim}
                    onClick={() => {
                      const action = activePendingAction;
                      setPendingAction(null);
                      onReleaseOrComplete(action.claimId, action.status);
                    }}
                  >
                    {isUpdatingClaim && (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    )}
                    {activePendingAction.status === "completed"
                      ? "Confirm Completed"
                      : "Confirm Release"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {issue.activeClaim && issue.claimState === "active_other" && (
          <p className="mt-1.5 text-muted-foreground">
            Currently claimed by another cohort member until{" "}
            <strong className="text-foreground">
              {formatEligibilityDate(issue.activeClaim.expiresAt)}
            </strong>
            . Pick another open issue or a learning task while this claim is
            active.
          </p>
        )}

        {issue.activeClaim && issue.claimState === "stale_reclaimable" && (
          <p className="mt-1.5 text-amber-800">
            The previous local claim expired on{" "}
            <strong>
              {formatEligibilityDate(issue.activeClaim.expiresAt)}
            </strong>
            . Per cohort rules (R11.3), stale claims do not block an issue — an
            active member may reclaim it.
          </p>
        )}

        {issue.completedClaim && issue.claimState === "completed_mine" && (
          <p className="mt-1.5 text-emerald-900">
            You marked this local claim completed on{" "}
            <strong>
              {formatEligibilityDate(
                issue.completedClaim.endedAt ?? issue.completedClaim.claimedAt,
              )}
            </strong>
            .
            {issue.completedClaim.note && (
              <span> Note: &ldquo;{issue.completedClaim.note}&rdquo;</span>
            )}
          </p>
        )}

        {issue.completedClaim && issue.claimState === "completed_other" && (
          <p className="mt-1.5 text-emerald-900">
            Work on this issue was marked completed by a cohort member on{" "}
            <strong>
              {formatEligibilityDate(
                issue.completedClaim.endedAt ?? issue.completedClaim.claimedAt,
              )}
            </strong>
            .
          </p>
        )}

        {!issue.activeClaim && !issue.completedClaim && (
          <p className="mt-1.5 text-muted-foreground">
            No active cohort claim on this issue.
          </p>
        )}
      </div>

      {/* Scope / Setup / Acceptance Criteria */}
      <div className="mt-5 space-y-4 text-sm">
        <DetailSection
          title="Scope notes"
          body={issue.scopeNotes}
          fallback="No curator scope summary provided yet — read the upstream issue description carefully."
        />
        <DetailSection
          title="Setup & prerequisites"
          body={issue.setupNotes}
          fallback="Follow the upstream repository README and CONTRIBUTING guide."
        />
        <DetailSection
          title="Acceptance criteria"
          body={issue.acceptanceCriteria}
          fallback="Include reproduction steps, focused tests, and respect maintainer review guidance."
        />
      </div>

      {/* Action Footer */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        {safeIssueUrl ? (
          <Button asChild variant="outline" size="sm">
            <a href={safeIssueUrl} target="_blank" rel="noopener noreferrer">
              Open Upstream Issue on GitHub
              <ExternalLink className="ml-1.5 size-3.5" aria-hidden="true" />
            </a>
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">
            Upstream link unavailable
          </span>
        )}

        {canClaimStatewise && !pausedCopy && (
          <Button type="button" size="sm" onClick={onOpenClaimDialog}>
            {issue.claimState === "stale_reclaimable"
              ? "Reclaim Issue"
              : "Record Work Intent"}
          </Button>
        )}

        {canClaimStatewise && pausedCopy && (
          <div className="flex flex-col items-end gap-1">
            <Button
              type="button"
              size="sm"
              disabled
              aria-describedby="claim-policy-disabled-reason"
            >
              {issue.claimState === "stale_reclaimable"
                ? "Reclaim Issue"
                : "Record Work Intent"}
            </Button>
            <span
              id="claim-policy-disabled-reason"
              className="text-right text-[11px] text-muted-foreground"
            >
              {pausedCopy.ctaHint}
            </span>
          </div>
        )}

        {repoBlocked && (
          <span className="text-xs font-medium text-destructive">
            Claiming disabled: repository is{" "}
            {issue.repository.isDeleted ? "unavailable" : "archived"}.
          </span>
        )}

        {!repoBlocked && issue.status !== "open" && (
          <span className="text-xs font-medium text-muted-foreground">
            Claiming unavailable while issue status is {issue.status}.
          </span>
        )}

        {!repoBlocked && issue.status === "open" && isCompleted && (
          <span className="text-xs font-medium text-emerald-800">
            Work on this issue has been marked completed.
          </span>
        )}

        {!repoBlocked &&
          issue.status === "open" &&
          !isCompleted &&
          !hasActiveMembership && (
            <span className="text-xs text-muted-foreground">
              Active cohort membership required to record a claim.
            </span>
          )}
      </div>
    </article>
  );
}

function DetailSection({
  title,
  body,
  fallback,
}: {
  title: string;
  body: string | null;
  fallback: string;
}) {
  return (
    <div>
      <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
        {body ?? fallback}
      </p>
    </div>
  );
}
