import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { getRepositoryClassificationStates } from "./get-repository-classifications";
import {
  GOVERNANCE_ISSUE_LIMIT,
  GOVERNANCE_REPOSITORY_LIMIT,
  TRACK_LIMIT,
  deriveIssueClaimState,
  deriveW05Permissions,
  selectCurrentIssueClaims,
  takeBounded,
  type ActiveRoleGrantRef,
  type CuratedIssueItem,
  type IssueClaimSummary,
  type RepositoryGovernanceData,
  type RepositorySummary,
  type TrackOption,
} from "../types/issues";

export { deriveW05Permissions, type ActiveRoleGrantRef };

/**
 * Queries Staff Repository & Issue Governance data (F11 / W05) using a
 * caller-scoped Supabase client strictly under Row Level Security.
 *
 * Boundaries, correctness & bounds:
 * - Scoped exclusively to already-registered repositories (F33 / D08 owns
 *   registration; Module 07 F23 owns project admission).
 * - Resolves each repository's current classification, earliest future-scheduled
 *   classification, and exact history/revocation counts independently via
 *   `public.resolve_repository_classifications` (`SECURITY INVOKER`), so high
 *   history volume on other repositories never drops older effective records.
 * - Full classification history is loaded per repository on demand with
 *   explicit pagination (`getRepositoryClassificationHistory`).
 */
export async function getRepositoriesGovernanceWithClient(
  supabase: SupabaseClient<Database>,
  activeRoles: ActiveRoleGrantRef[],
  nowMs: number = Date.now(),
): Promise<RepositoryGovernanceData> {
  const permissions = deriveW05Permissions(activeRoles);

  if (!permissions.canAccessW05) {
    return {
      repositories: [],
      issues: [],
      tracks: [],
      permissions,
      repositoriesTruncated: false,
      issuesTruncated: false,
    };
  }

  const [reposRes, issuesRes, tracksRes] = await Promise.all([
    supabase
      .from("repositories")
      .select(
        "id, github_repo_id, full_name, html_url, is_archived, is_deleted, sync_status, last_synced_at, last_sync_error",
      )
      .order("full_name", { ascending: true })
      .order("id", { ascending: true })
      .range(0, GOVERNANCE_REPOSITORY_LIMIT),
    supabase
      .from("curated_issues")
      .select(
        "id, repository_id, github_issue_number, title, html_url, track_id, difficulty, scope_notes, setup_notes, acceptance_criteria, status, last_checked_at, updated_at",
      )
      .order("status", { ascending: true })
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(0, GOVERNANCE_ISSUE_LIMIT),
    supabase
      .from("tracks")
      .select("id, code, name")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .limit(TRACK_LIMIT),
  ]);

  const primaryError = reposRes.error ?? issuesRes.error ?? tracksRes.error;
  if (primaryError) {
    return {
      repositories: [],
      issues: [],
      tracks: [],
      permissions,
      repositoriesTruncated: false,
      issuesTruncated: false,
      error:
        "Unable to load repository governance records right now. Please try again.",
    };
  }

  const boundedRepos = takeBounded(reposRes.data, GOVERNANCE_REPOSITORY_LIMIT);
  const boundedIssues = takeBounded(issuesRes.data, GOVERNANCE_ISSUE_LIMIT);
  const tracks: TrackOption[] = (tracksRes.data ?? []).map((t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
  }));
  const trackMap = new Map(tracks.map((t) => [t.id, t.name]));

  const boundedRepoIds = new Set(boundedRepos.items.map((r) => r.id));
  const issueRepoIds = boundedIssues.items.map((i) => i.repository_id);
  const missingIssueRepoIds = Array.from(
    new Set(issueRepoIds.filter((id) => !boundedRepoIds.has(id))),
  );
  const allRelevantRepoIds = Array.from(
    new Set([...boundedRepoIds, ...issueRepoIds]),
  );
  const issueIds = boundedIssues.items.map((i) => i.id);

  if (allRelevantRepoIds.length === 0) {
    return {
      repositories: [],
      issues: [],
      tracks,
      permissions,
      repositoriesTruncated: boundedRepos.hasMore,
      issuesTruncated: boundedIssues.hasMore,
    };
  }

  const [classificationStatesRes, claimsRes, extraReposRes] = await Promise.all(
    [
      getRepositoryClassificationStates(supabase, allRelevantRepoIds, nowMs),
      issueIds.length > 0
        ? supabase
            .from("issue_claims")
            .select("id, issue_id, status, claimed_at, expires_at, ended_at")
            .in("issue_id", issueIds)
            .in("status", ["active", "completed"])
        : Promise.resolve(null),
      missingIssueRepoIds.length > 0
        ? supabase
            .from("repositories")
            .select(
              "id, github_repo_id, full_name, html_url, is_archived, is_deleted, sync_status, last_synced_at, last_sync_error",
            )
            .in("id", missingIssueRepoIds)
        : Promise.resolve(null),
    ],
  );

  const secondaryError =
    classificationStatesRes.error ?? claimsRes?.error ?? extraReposRes?.error;
  if (secondaryError) {
    return {
      repositories: [],
      issues: [],
      tracks,
      permissions,
      repositoriesTruncated: boundedRepos.hasMore,
      issuesTruncated: boundedIssues.hasMore,
      error:
        "Unable to load repository governance records right now. Please try again.",
    };
  }

  const classificationStates = classificationStatesRes.data;

  const toRepositorySummary = (
    r: (typeof boundedRepos.items)[number],
  ): RepositorySummary => {
    const state = classificationStates.get(r.id);

    return {
      id: r.id,
      githubRepoId: r.github_repo_id,
      fullName: r.full_name,
      htmlUrl: r.html_url,
      isArchived: r.is_archived,
      isDeleted: r.is_deleted,
      syncStatus: r.sync_status,
      lastSyncedAt: r.last_synced_at,
      lastSyncError: r.last_sync_error,
      currentClassification: state?.current ?? null,
      scheduledClassification: state?.scheduled ?? null,
      historyCount: state?.historyCount ?? 0,
      revocationCount: state?.revocationCount ?? 0,
    };
  };

  const repositories: RepositorySummary[] =
    boundedRepos.items.map(toRepositorySummary);

  const repoMap = new Map<string, RepositorySummary>(
    repositories.map((r) => [r.id, r]),
  );
  for (const extraRepo of extraReposRes?.data ?? []) {
    if (!repoMap.has(extraRepo.id)) {
      repoMap.set(extraRepo.id, toRepositorySummary(extraRepo));
    }
  }

  const claimsByIssue = new Map<string, IssueClaimSummary[]>();
  for (const c of claimsRes?.data ?? []) {
    const derived = deriveIssueClaimState(
      { status: c.status, expiresAt: c.expires_at, isOwnClaim: false },
      nowMs,
    );
    const summary: IssueClaimSummary = {
      id: c.id,
      issueId: c.issue_id,
      status: c.status,
      note: null,
      claimedAt: c.claimed_at,
      expiresAt: c.expires_at,
      endedAt: c.ended_at,
      isOwnClaim: false,
      isExpiredActive: derived.isExpiredActive,
    };
    const existing = claimsByIssue.get(c.issue_id);
    if (existing) {
      existing.push(summary);
    } else {
      claimsByIssue.set(c.issue_id, [summary]);
    }
  }

  const issues: CuratedIssueItem[] = [];
  for (const row of boundedIssues.items) {
    const repo = repoMap.get(row.repository_id);
    if (!repo) continue;
    const { activeClaim, completedClaim } = selectCurrentIssueClaims(
      claimsByIssue.get(row.id) ?? [],
    );
    const { state } = deriveIssueClaimState(
      activeClaim ?? completedClaim,
      nowMs,
    );

    issues.push({
      id: row.id,
      repositoryId: row.repository_id,
      githubIssueNumber: row.github_issue_number,
      title: row.title,
      htmlUrl: row.html_url,
      trackId: row.track_id,
      trackName: row.track_id ? (trackMap.get(row.track_id) ?? null) : null,
      difficulty: row.difficulty,
      scopeNotes: row.scope_notes,
      setupNotes: row.setup_notes,
      acceptanceCriteria: row.acceptance_criteria,
      status: row.status,
      lastCheckedAt: row.last_checked_at,
      updatedAt: row.updated_at,
      repository: {
        id: repo.id,
        fullName: repo.fullName,
        htmlUrl: repo.htmlUrl,
        isArchived: repo.isArchived,
        isDeleted: repo.isDeleted,
        syncStatus: repo.syncStatus,
        category: repo.currentClassification?.category ?? null,
        eligibilityEffectiveFrom:
          repo.currentClassification?.effectiveStart ?? null,
      },
      activeClaim,
      completedClaim,
      claimState: state,
    });
  }

  return {
    repositories,
    issues,
    tracks,
    permissions,
    repositoriesTruncated: boundedRepos.hasMore,
    issuesTruncated: boundedIssues.hasMore,
  };
}

/**
 * Queries Staff Repository & Issue Governance data (F11 / W05) strictly under
 * the authenticated caller's JWT and RLS policies.
 */
export async function getRepositoriesGovernance(
  activeRoles: ActiveRoleGrantRef[],
): Promise<RepositoryGovernanceData> {
  const supabase = await createClient();
  return getRepositoriesGovernanceWithClient(supabase, activeRoles);
}
