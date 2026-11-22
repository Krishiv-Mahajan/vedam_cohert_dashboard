import { createClient } from "@/lib/supabase/server";
import {
  CLASSIFICATION_HISTORY_LIMIT,
  ISSUE_BANK_LIMIT,
  TRACK_LIMIT,
  deriveIssueClaimState,
  evaluateIssueClaimPolicy,
  parseEffectivePeriod,
  resolveClassificationTimeline,
  takeBounded,
  type CuratedIssueItem,
  type IssueBankData,
  type IssueClaimSummary,
  type RepositoryCategory,
  type TrackOption,
} from "../types/issues";

/**
 * Queries the Learner Issue Bank (F11 / S08) strictly under the caller's
 * authenticated Supabase JWT and Row Level Security.
 *
 * Performance & privacy guarantees:
 * - Bounded reads (`ISSUE_BANK_LIMIT = 100`, `open` issues prioritized first).
 * - Secondary queries fetch only the repositories, classifications, and active
 *   claims belonging to the returned page of curated issues.
 * - Never exposes peer `membership_id` or peer claim notes to other learners.
 * - Separately surfaces policy query failures (`query_error`) from missing or
 *   unresolved `issue_claims` policy configuration.
 */
export async function getCuratedIssues(
  callerMembershipIds: string[],
  hasActiveMembership: boolean,
): Promise<IssueBankData> {
  const supabase = await createClient();
  const nowMs = Date.now();
  const ownMembershipSet = new Set(callerMembershipIds);

  const [issuesRes, tracksRes, policyRes] = await Promise.all([
    supabase
      .from("curated_issues")
      .select(
        "id, repository_id, github_issue_number, title, html_url, track_id, difficulty, scope_notes, setup_notes, acceptance_criteria, status, last_checked_at, updated_at",
      )
      .order("status", { ascending: true })
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(0, ISSUE_BANK_LIMIT),
    supabase
      .from("tracks")
      .select("id, code, name")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .limit(TRACK_LIMIT),
    supabase
      .from("policies")
      .select(
        "id, key, policy_versions(status, config, unresolved_keys, effective_from, effective_to)",
      )
      .eq("key", "issue_claims")
      .maybeSingle(),
  ]);

  if (policyRes.error) {
    console.error(
      "[F11_POLICY_QUERY_ERROR]",
      policyRes.error.code ?? "unknown",
    );
  }

  const claimPolicy = evaluateIssueClaimPolicy(
    {
      error: Boolean(policyRes.error),
      policy: policyRes.data,
    },
    nowMs,
  );

  const primaryError = issuesRes.error ?? tracksRes.error;
  if (primaryError) {
    return {
      issues: [],
      tracks: [],
      repositories: [],
      hasActiveMembership,
      claimPolicy,
      truncated: false,
      error: "Unable to load curated issues right now. Please try again.",
    };
  }

  const boundedIssues = takeBounded(issuesRes.data, ISSUE_BANK_LIMIT);
  const trackList: TrackOption[] = (tracksRes.data ?? []).map((t) => ({
    id: t.id,
    code: t.code,
    name: t.name,
  }));
  const trackMap = new Map(trackList.map((t) => [t.id, t.name]));

  if (boundedIssues.items.length === 0) {
    return {
      issues: [],
      tracks: trackList,
      repositories: [],
      hasActiveMembership,
      claimPolicy,
      truncated: false,
    };
  }

  const issueIds = boundedIssues.items.map((row) => row.id);
  const repoIds = Array.from(
    new Set(boundedIssues.items.map((row) => row.repository_id)),
  );

  const [reposRes, classificationsRes, claimsRes] = await Promise.all([
    supabase
      .from("repositories")
      .select("id, full_name, html_url, is_archived, is_deleted, sync_status")
      .in("id", repoIds)
      .order("full_name", { ascending: true }),
    supabase
      .from("repository_classifications")
      .select("repository_id, category, effective_period, created_at")
      .in("repository_id", repoIds)
      .order("created_at", { ascending: false })
      .limit(CLASSIFICATION_HISTORY_LIMIT),
    supabase
      .from("issue_claims")
      .select(
        "id, issue_id, membership_id, status, note, claimed_at, expires_at, ended_at",
      )
      .in("issue_id", issueIds)
      .eq("status", "active"),
  ]);

  const secondaryError =
    reposRes.error ?? classificationsRes.error ?? claimsRes.error;
  if (secondaryError) {
    return {
      issues: [],
      tracks: trackList,
      repositories: [],
      hasActiveMembership,
      claimPolicy,
      truncated: false,
      error: "Unable to load curated issues right now. Please try again.",
    };
  }

  const classificationsByRepo = new Map<
    string,
    Array<{
      category: RepositoryCategory;
      effectiveStart: string | null;
      effectiveEnd: string | null;
    }>
  >();

  for (const row of classificationsRes.data ?? []) {
    const parsed = parseEffectivePeriod(row.effective_period);
    const list = classificationsByRepo.get(row.repository_id) ?? [];
    list.push({
      category: row.category,
      effectiveStart: parsed.start,
      effectiveEnd: parsed.end,
    });
    classificationsByRepo.set(row.repository_id, list);
  }

  const repoMap = new Map(
    (reposRes.data ?? []).map((repo) => {
      const { current } = resolveClassificationTimeline(
        classificationsByRepo.get(repo.id) ?? [],
        nowMs,
      );
      return [
        repo.id,
        {
          id: repo.id,
          fullName: repo.full_name,
          htmlUrl: repo.html_url,
          isArchived: repo.is_archived,
          isDeleted: repo.is_deleted,
          syncStatus: repo.sync_status,
          category: current?.category ?? null,
          eligibilityEffectiveFrom: current?.effectiveStart ?? null,
        },
      ] as const;
    }),
  );

  // Active claim lookup (at most one active claim per issue due to partial unique index)
  const activeClaimByIssue = new Map<string, IssueClaimSummary>();
  for (const c of claimsRes.data ?? []) {
    const isOwnClaim = ownMembershipSet.has(c.membership_id);
    const derived = deriveIssueClaimState(
      { status: c.status, expiresAt: c.expires_at, isOwnClaim },
      nowMs,
    );
    activeClaimByIssue.set(c.issue_id, {
      id: c.id,
      issueId: c.issue_id,
      status: c.status,
      note: isOwnClaim ? c.note : null,
      claimedAt: c.claimed_at,
      expiresAt: c.expires_at,
      endedAt: c.ended_at,
      isOwnClaim,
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
      repository: repo,
      activeClaim,
      claimState: state,
    });
  }

  const repositories = Array.from(repoMap.values()).map((r) => ({
    id: r.id,
    fullName: r.fullName,
    category: r.category,
    isArchived: r.isArchived,
    isDeleted: r.isDeleted,
  }));

  return {
    issues,
    tracks: trackList,
    repositories,
    hasActiveMembership,
    claimPolicy,
    truncated: boundedIssues.hasMore,
  };
}
