import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { getRepositoryClassificationStates } from "./get-repository-classifications";
import {
  ISSUE_BANK_LIMIT,
  TRACK_LIMIT,
  deriveIssueClaimState,
  evaluateIssueClaimPolicy,
  selectCurrentIssueClaims,
  takeBounded,
  type CuratedIssueItem,
  type IssueBankData,
  type IssueClaimSummary,
  type TrackOption,
} from "../types/issues";

/**
 * Queries the Learner Issue Bank (F11 / S08) using a caller-scoped Supabase
 * client strictly under Row Level Security.
 *
 * Performance, correctness & privacy guarantees:
 * - Bounded issue reads (`ISSUE_BANK_LIMIT = 100`, `open` prioritized first).
 * - Resolves each repository's current classification independently via
 *   `public.resolve_repository_classifications` (`SECURITY INVOKER`), so high
 *   classification history volume on other repositories can never push an
 *   older still-effective classification out of the result.
 * - Never exposes peer `membership_id` or peer claim notes to other learners.
 * - Separately surfaces policy query failures (`query_error`) from missing or
 *   unresolved `issue_claims` policy configuration.
 */
export async function getCuratedIssuesWithClient(
  supabase: SupabaseClient<Database>,
  callerMembershipIds: string[],
  hasActiveMembership: boolean,
  nowMs: number = Date.now(),
): Promise<IssueBankData> {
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

  const [reposRes, classificationStatesRes, claimsRes] = await Promise.all([
    supabase
      .from("repositories")
      .select("id, full_name, html_url, is_archived, is_deleted, sync_status")
      .in("id", repoIds)
      .order("full_name", { ascending: true }),
    getRepositoryClassificationStates(supabase, repoIds, nowMs),
    supabase
      .from("issue_claims")
      .select(
        "id, issue_id, membership_id, status, note, claimed_at, expires_at, ended_at",
      )
      .in("issue_id", issueIds)
      .in("status", ["active", "completed"]),
  ]);

  const secondaryError =
    reposRes.error ?? classificationStatesRes.error ?? claimsRes.error;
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

  const classificationStates = classificationStatesRes.data;

  const repoMap = new Map(
    (reposRes.data ?? []).map((repo) => {
      const current = classificationStates.get(repo.id)?.current ?? null;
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

  // Group active and completed claims per issue; never expose peer membership_id or notes.
  const claimsByIssue = new Map<string, IssueClaimSummary[]>();
  for (const c of claimsRes.data ?? []) {
    const isOwnClaim = ownMembershipSet.has(c.membership_id);
    const derived = deriveIssueClaimState(
      { status: c.status, expiresAt: c.expires_at, isOwnClaim },
      nowMs,
    );
    const summary: IssueClaimSummary = {
      id: c.id,
      issueId: c.issue_id,
      status: c.status,
      note: isOwnClaim ? c.note : null,
      claimedAt: c.claimed_at,
      expiresAt: c.expires_at,
      endedAt: c.ended_at,
      isOwnClaim,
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
      repository: repo,
      activeClaim,
      completedClaim,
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

/**
 * Queries the Learner Issue Bank (F11 / S08) strictly under the caller's
 * authenticated Supabase JWT and Row Level Security.
 */
export async function getCuratedIssues(
  callerMembershipIds: string[],
  hasActiveMembership: boolean,
): Promise<IssueBankData> {
  const supabase = await createClient();
  return getCuratedIssuesWithClient(
    supabase,
    callerMembershipIds,
    hasActiveMembership,
  );
}
