import { createClient } from "@/lib/supabase/server";
import {
  CLASSIFICATION_HISTORY_LIMIT,
  GOVERNANCE_ISSUE_LIMIT,
  GOVERNANCE_REPOSITORY_LIMIT,
  TRACK_LIMIT,
  deriveIssueClaimState,
  deriveW05Permissions,
  getPeriodState,
  parseEffectivePeriod,
  resolveClassificationTimeline,
  takeBounded,
  type ActiveRoleGrantRef,
  type CuratedIssueItem,
  type IssueClaimSummary,
  type RepositoryClassificationRecord,
  type RepositoryGovernanceData,
  type RepositorySummary,
  type TrackOption,
} from "../types/issues";

export { deriveW05Permissions, type ActiveRoleGrantRef };

/**
 * Queries Staff Repository & Issue Governance data (F11 / W05) strictly under
 * the authenticated caller's JWT and RLS policies.
 *
 * Boundaries & bounds:
 * - Scoped exclusively to already-registered repositories (F33 / D08 owns registration;
 *   Module 07 F23 owns project admission).
 * - Bounded reads (`<= 100` repositories, `<= 100` curated issues, `<= 1000`
 *   classification history rows) with explicit truncation flags.
 */
export async function getRepositoriesGovernance(
  activeRoles: ActiveRoleGrantRef[],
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
      historyTruncated: false,
    };
  }

  const supabase = await createClient();
  const nowMs = Date.now();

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
      historyTruncated: false,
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
      historyTruncated: false,
    };
  }

  const [classificationsRes, claimsRes, extraReposRes] = await Promise.all([
    supabase
      .from("repository_classifications")
      .select(
        "id, repository_id, category, effective_period, reason, end_reason, is_revocation, policy_version_id, created_at",
      )
      .in("repository_id", allRelevantRepoIds)
      .order("created_at", { ascending: false })
      .range(0, CLASSIFICATION_HISTORY_LIMIT),
    issueIds.length > 0
      ? supabase
          .from("issue_claims")
          .select("id, issue_id, status, claimed_at, expires_at, ended_at")
          .in("issue_id", issueIds)
          .eq("status", "active")
      : Promise.resolve(null),
    missingIssueRepoIds.length > 0
      ? supabase
          .from("repositories")
          .select(
            "id, github_repo_id, full_name, html_url, is_archived, is_deleted, sync_status, last_synced_at, last_sync_error",
          )
          .in("id", missingIssueRepoIds)
      : Promise.resolve(null),
  ]);

  const secondaryError =
    classificationsRes.error ?? claimsRes?.error ?? extraReposRes?.error;
  if (secondaryError) {
    return {
      repositories: [],
      issues: [],
      tracks,
      permissions,
      repositoriesTruncated: boundedRepos.hasMore,
      issuesTruncated: boundedIssues.hasMore,
      historyTruncated: false,
      error:
        "Unable to load repository governance records right now. Please try again.",
    };
  }

  const boundedClassifications = takeBounded(
    classificationsRes.data,
    CLASSIFICATION_HISTORY_LIMIT,
  );

  const historyByRepo = new Map<string, RepositoryClassificationRecord[]>();
  for (const row of boundedClassifications.items) {
    const parsed = parseEffectivePeriod(row.effective_period);
    const periodState = getPeriodState(parsed.start, parsed.end, nowMs);

    const record: RepositoryClassificationRecord = {
      id: row.id,
      repositoryId: row.repository_id,
      category: row.category,
      effectiveStart: parsed.start,
      effectiveEnd: parsed.end,
      periodState,
      isRevocation: row.is_revocation,
      reason: row.reason,
      endReason: row.end_reason,
      policyVersionId: row.policy_version_id,
      createdAt: row.created_at,
    };

    const existing = historyByRepo.get(row.repository_id) ?? [];
    existing.push(record);
    historyByRepo.set(row.repository_id, existing);
  }

  const toRepositorySummary = (
    r: (typeof boundedRepos.items)[number],
  ): RepositorySummary => {
    const history = historyByRepo.get(r.id) ?? [];
    const { current, scheduled } = resolveClassificationTimeline(
      history,
      nowMs,
    );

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
      currentClassification: current,
      scheduledClassification: scheduled,
      classificationHistory: history,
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

  const activeClaimByIssue = new Map<string, IssueClaimSummary>();
  for (const c of claimsRes?.data ?? []) {
    const derived = deriveIssueClaimState(
      { status: c.status, expiresAt: c.expires_at, isOwnClaim: false },
      nowMs,
    );
    activeClaimByIssue.set(c.issue_id, {
      id: c.id,
      issueId: c.issue_id,
      status: c.status,
      note: null,
      claimedAt: c.claimed_at,
      expiresAt: c.expires_at,
      endedAt: c.ended_at,
      isOwnClaim: false,
      isExpiredActive: derived.isExpiredActive,
    });
  }

  const issues: CuratedIssueItem[] = [];
  for (const row of boundedIssues.items) {
    const repo = repoMap.get(row.repository_id);
    if (!repo) continue;
    const activeClaim = activeClaimByIssue.get(row.id) ?? null;
    const { state } = deriveIssueClaimState(activeClaim, nowMs);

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
    historyTruncated: boundedClassifications.hasMore,
  };
}
