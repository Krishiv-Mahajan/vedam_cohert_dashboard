"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  ExternalLink,
  GitBranch,
  History,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState } from "@/components/shared";
import { cn } from "@/lib/utils";
import {
  CLASSIFICATION_HISTORY_LIMIT,
  GOVERNANCE_ISSUE_LIMIT,
  GOVERNANCE_REPOSITORY_LIMIT,
  safeGitHubUrl,
  type CuratedIssueItem,
  type RepositoryGovernanceData,
  type RepositorySummary,
} from "../types/issues";
import { ClassifyRepositoryDialog } from "./classify-repository-dialog";
import { CuratedIssueFormDialog } from "./curated-issue-form-dialog";
import {
  RepositoryEligibilityBadge,
  formatEligibilityDate,
} from "./repository-eligibility-badge";

interface RepositoryGovernanceWorkspaceProps {
  initialData: RepositoryGovernanceData;
}

/**
 * Staff Repository & Issue Governance Workspace (F11 / W05).
 *
 * Scope boundaries (confirmed):
 * - Manages already-registered repositories (reclassification + history) and
 *   curated issues within the caller's scoped role grants.
 * - Repository registration / ingestion belongs to Module 05 F33 / D08.
 * - Student project incubation / admission belongs to Module 07 F23 (Anuruddha);
 *   this tab structure leaves a clean integration seam without touching projects.
 */
export function RepositoryGovernanceWorkspace({
  initialData,
}: RepositoryGovernanceWorkspaceProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"repositories" | "issues">(
    "repositories",
  );
  const [classifyingRepo, setClassifyingRepo] =
    useState<RepositorySummary | null>(null);
  const [issueDialogState, setIssueDialogState] = useState<{
    open: boolean;
    editing: CuratedIssueItem | null;
  }>({ open: false, editing: null });
  const [expandedRepoId, setExpandedRepoId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const { permissions } = initialData;

  const canClassifyRepo = (repoId: string) =>
    permissions.canClassifyGlobal ||
    permissions.classifiableRepositoryIds.includes(repoId);

  const curatableRepositories = useMemo(() => {
    if (
      permissions.canCurateGlobal ||
      permissions.curatableTrackIds.length > 0
    ) {
      return initialData.repositories;
    }
    return initialData.repositories.filter((r) =>
      permissions.curatableRepositoryIds.includes(r.id),
    );
  }, [initialData.repositories, permissions]);

  const canCurateAny =
    permissions.canCurateGlobal ||
    permissions.curatableTrackIds.length > 0 ||
    permissions.curatableRepositoryIds.length > 0;

  const canCurateIssue = (issue: CuratedIssueItem) =>
    permissions.canCurateGlobal ||
    permissions.curatableRepositoryIds.includes(issue.repositoryId) ||
    (issue.trackId !== null &&
      permissions.curatableTrackIds.includes(issue.trackId));

  const allowedTrackIds = useMemo(() => {
    if (
      permissions.canCurateGlobal ||
      permissions.curatableRepositoryIds.length > 0
    ) {
      return null;
    }
    return permissions.curatableTrackIds;
  }, [permissions]);

  if (initialData.error) {
    return (
      <ErrorState
        title="Unable to load Repository Governance"
        message={initialData.error}
        onRetry={() => router.refresh()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {banner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {(initialData.repositoriesTruncated ||
        initialData.issuesTruncated ||
        initialData.historyTruncated) && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950"
        >
          Bounded view active:{" "}
          {[
            initialData.repositoriesTruncated
              ? `first ${GOVERNANCE_REPOSITORY_LIMIT} registered repositories`
              : null,
            initialData.issuesTruncated
              ? `top ${GOVERNANCE_ISSUE_LIMIT} curated issues (open prioritized)`
              : null,
            initialData.historyTruncated
              ? `most recent ${CLASSIFICATION_HISTORY_LIMIT} classification records`
              : null,
          ]
            .filter(Boolean)
            .join(", ")}
          .
        </div>
      )}

      {/* Tabs + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-3">
        <div
          role="tablist"
          aria-label="Repository governance sections"
          className="inline-flex rounded-xl border border-border bg-card p-1 shadow-xs"
        >
          <button
            id="w05-tab-repositories"
            type="button"
            role="tab"
            aria-selected={activeTab === "repositories"}
            aria-controls="w05-panel-repositories"
            onClick={() => setActiveTab("repositories")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "repositories"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Repositories &amp; Eligibility ({initialData.repositories.length})
          </button>

          <button
            id="w05-tab-issues"
            type="button"
            role="tab"
            aria-selected={activeTab === "issues"}
            aria-controls="w05-panel-issues"
            onClick={() => setActiveTab("issues")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "issues"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <ListChecks className="size-3.5" aria-hidden="true" />
            Curated Issues ({initialData.issues.length})
          </button>
        </div>

        {activeTab === "issues" &&
          canCurateAny &&
          curatableRepositories.length > 0 && (
            <Button
              type="button"
              size="sm"
              onClick={() => setIssueDialogState({ open: true, editing: null })}
            >
              <Plus className="mr-1.5 size-3.5" />
              Curate Issue
            </Button>
          )}
      </div>

      {/* Tab 1: Registered Repositories & Classification History */}
      {activeTab === "repositories" && (
        <div
          id="w05-panel-repositories"
          role="tabpanel"
          aria-labelledby="w05-tab-repositories"
          className="space-y-4"
        >
          {initialData.repositories.length === 0 ? (
            <EmptyState
              icon={GitBranch}
              title="No registered repositories yet"
              description="W05 governs eligibility and curated issues for already-registered repositories. Repositories appear here once ingested through the approved GitHub integration workflow (F33 / D08)."
            />
          ) : (
            initialData.repositories.map((repo) => {
              const isExpanded = expandedRepoId === repo.id;
              const canClassify = canClassifyRepo(repo.id);
              const safeRepoUrl = safeGitHubUrl(repo.htmlUrl);
              const revocationCount = repo.classificationHistory.filter(
                (h) => h.isRevocation,
              ).length;

              return (
                <section
                  key={repo.id}
                  className="rounded-2xl border border-border bg-card p-5 shadow-card"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-mono text-base font-bold text-foreground">
                          {repo.fullName}
                        </h2>
                        {safeRepoUrl ? (
                          <a
                            href={safeRepoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            GitHub
                            <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            GitHub link unavailable
                          </span>
                        )}
                      </div>

                      <RepositoryEligibilityBadge
                        category={repo.currentClassification?.category ?? null}
                        effectiveFrom={
                          repo.currentClassification?.effectiveStart ?? null
                        }
                        isArchived={repo.isArchived}
                        isDeleted={repo.isDeleted}
                      />

                      {repo.scheduledClassification && (
                        <p className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-900">
                          <CalendarClock
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Scheduled:{" "}
                            <strong className="capitalize">
                              {repo.scheduledClassification.category}
                            </strong>{" "}
                            starting{" "}
                            {formatEligibilityDate(
                              repo.scheduledClassification.effectiveStart,
                            )}
                          </span>
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <RefreshCw className="size-3" aria-hidden="true" />
                          Sync:{" "}
                          <strong className="text-foreground">
                            {repo.syncStatus}
                          </strong>
                        </span>
                        {repo.lastSyncedAt && (
                          <span>
                            Last synced:{" "}
                            {formatEligibilityDate(repo.lastSyncedAt)}
                          </span>
                        )}
                        <span>
                          History entries: {repo.classificationHistory.length}
                        </span>
                        {revocationCount > 0 && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                            <AlertTriangle className="size-3" />
                            {revocationCount} revocation
                            {revocationCount === 1 ? "" : "s"}
                          </span>
                        )}
                      </div>

                      {repo.lastSyncError && (
                        <p className="text-xs text-destructive">
                          Last sync error: {repo.lastSyncError}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-expanded={isExpanded}
                        onClick={() =>
                          setExpandedRepoId(isExpanded ? null : repo.id)
                        }
                      >
                        <History className="mr-1.5 size-3.5" />
                        {isExpanded ? "Hide History" : "View History"}
                      </Button>

                      {canClassify && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setClassifyingRepo(repo)}
                        >
                          Reclassify
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Classification & Revocation History */}
                  {isExpanded && (
                    <div className="mt-4 border-t border-border pt-4">
                      <h3 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                        Effective-Dated Eligibility &amp; Revocation History
                      </h3>
                      {repo.classificationHistory.length === 0 ? (
                        <p className="mt-2 text-xs text-muted-foreground">
                          No classification periods recorded yet.
                        </p>
                      ) : (
                        <div className="mt-2 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-border text-[11px] text-muted-foreground uppercase">
                                <th className="py-2 pr-3">Category</th>
                                <th className="py-2 pr-3">Effective From</th>
                                <th className="py-2 pr-3">Ended</th>
                                <th className="py-2 pr-3">Status</th>
                                <th className="py-2">Rationale</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                              {repo.classificationHistory.map((h) => (
                                <tr key={h.id}>
                                  <td className="py-2.5 pr-3 font-semibold text-foreground capitalize">
                                    {h.category}
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                                    {formatEligibilityDate(h.effectiveStart)}
                                  </td>
                                  <td className="py-2.5 pr-3 font-mono text-muted-foreground">
                                    {h.effectiveEnd
                                      ? formatEligibilityDate(h.effectiveEnd)
                                      : "Open-ended"}
                                  </td>
                                  <td className="py-2.5 pr-3">
                                    {h.isRevocation ? (
                                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                        Revoked
                                      </span>
                                    ) : h.periodState === "current" ? (
                                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                                        Active
                                      </span>
                                    ) : h.periodState === "scheduled" ? (
                                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-900">
                                        Scheduled
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                                        Historical
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 text-muted-foreground">
                                    <p>{h.reason}</p>
                                    {h.endReason && (
                                      <p className="mt-0.5 text-[11px] italic">
                                        Ended: {h.endReason}
                                      </p>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {/* Tab 2: Curated Issues Governance */}
      {activeTab === "issues" && (
        <div
          id="w05-panel-issues"
          role="tabpanel"
          aria-labelledby="w05-tab-issues"
          className="space-y-4"
        >
          {initialData.issues.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="No curated issues yet"
              description={
                initialData.repositories.length === 0
                  ? "Register repositories via the approved integration workflow (F33 / D08) before curating issues."
                  : "Publish well-scoped issues with setup guidance and acceptance criteria so learners can discover them in S08."
              }
              action={
                canCurateAny && curatableRepositories.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      setIssueDialogState({ open: true, editing: null })
                    }
                  >
                    <Plus className="mr-1.5 size-3.5" />
                    Curate First Issue
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/50 text-[11px] text-muted-foreground uppercase">
                      <th className="px-4 py-3">Issue</th>
                      <th className="px-4 py-3">Repo Category</th>
                      <th className="px-4 py-3">Track / Difficulty</th>
                      <th className="px-4 py-3">Issue Status</th>
                      <th className="px-4 py-3">Claim Hygiene</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {initialData.issues.map((issue) => {
                      const safeIssueUrl = safeGitHubUrl(issue.htmlUrl);
                      return (
                        <tr key={issue.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-foreground">
                              {issue.title}
                            </p>
                            {safeIssueUrl ? (
                              <a
                                href={safeIssueUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-primary hover:underline"
                              >
                                {issue.repository.fullName} #
                                {issue.githubIssueNumber}
                                <ExternalLink className="size-3" />
                              </a>
                            ) : (
                              <span className="mt-0.5 inline-block font-mono text-[11px] text-muted-foreground">
                                {issue.repository.fullName} #
                                {issue.githubIssueNumber} (Invalid link)
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <RepositoryEligibilityBadge
                              category={issue.repository.category}
                              effectiveFrom={
                                issue.repository.eligibilityEffectiveFrom
                              }
                              isArchived={issue.repository.isArchived}
                              isDeleted={issue.repository.isDeleted}
                              showDate={false}
                            />
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            <p>{issue.trackName ?? "Unassigned track"}</p>
                            <p className="capitalize">
                              {issue.difficulty ?? "Unspecified"}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-medium text-foreground capitalize">
                            {issue.status}
                          </td>
                          <td className="px-4 py-3">
                            {issue.claimState === "stale_reclaimable" ? (
                              <span className="font-semibold text-amber-800">
                                Stale (expired{" "}
                                {formatEligibilityDate(
                                  issue.activeClaim?.expiresAt,
                                )}
                                )
                              </span>
                            ) : issue.activeClaim ? (
                              <span className="text-foreground">
                                Active until{" "}
                                {formatEligibilityDate(
                                  issue.activeClaim.expiresAt,
                                )}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">
                                Unclaimed
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canCurateIssue(issue) ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setIssueDialogState({
                                    open: true,
                                    editing: issue,
                                  })
                                }
                              >
                                <Pencil className="mr-1 size-3" />
                                Edit
                              </Button>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">
                                Out of scope
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <ClassifyRepositoryDialog
        key={classifyingRepo?.id ?? "closed"}
        repository={classifyingRepo}
        onClose={() => setClassifyingRepo(null)}
        onClassified={() => {
          setClassifyingRepo(null);
          setBanner(
            "Repository eligibility updated with a new non-retroactive effective period.",
          );
          router.refresh();
        }}
      />

      <CuratedIssueFormDialog
        key={
          issueDialogState.editing?.id ??
          (issueDialogState.open ? "new" : "closed")
        }
        isOpen={issueDialogState.open}
        editingIssue={issueDialogState.editing}
        repositories={curatableRepositories}
        tracks={initialData.tracks}
        allowedTrackIds={allowedTrackIds}
        onClose={() => setIssueDialogState({ open: false, editing: null })}
        onSaved={() => {
          const wasEdit = Boolean(issueDialogState.editing);
          setIssueDialogState({ open: false, editing: null });
          setBanner(
            wasEdit
              ? "Curated issue updated."
              : "New curated issue published to the Learner Issue Bank.",
          );
          router.refresh();
        }}
      />
    </div>
  );
}
