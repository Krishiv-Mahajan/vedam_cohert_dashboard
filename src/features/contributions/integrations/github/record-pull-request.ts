import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import type {
  GitHubPullRequestRef,
  ResolvedPullRequest,
} from "../../types/pull-requests";
import type { LinkedIssueEvidence, LinkedIssueSummary } from "./linked-issue";
import { getLastRateLimit } from "./client";
import { findRecentPullRequestRecord } from "./evidence-cache";
import { resolvePullRequest } from "./resolve-pull-request";
import {
  SUBMISSIONS_PER_HOUR,
  buildRateLimitedQuota,
  type SubmissionQuotaStatus,
} from "./shared-quota";
import { upsertPullRequest } from "./upsert-pull-request";

/**
 * The work behind the ingestion route once the caller is known to be a signed-in
 * authorized member: answer from our own rows first (and reject cached non-author
 * hits) without spending a slot; reserve a quota slot immediately before asking
 * GitHub so every external read is gated and the shared API budget stays protected.
 *
 * The slot is reserved with the service-role client because the reservation
 * spends a counter shared by the whole programme, which a learner must not be
 * able to reset; the actor passed in is the verified session user, so the spend
 * still belongs to them. Everything else runs as the learner, under RLS.
 */
export type RecordPullRequestResult =
  | {
      kind: "recorded" | "cached";
      pullRequestId: string;
      repositoryId: string;
      resolved: ResolvedPullRequest;
      linkedIssue: LinkedIssueSummary | null;
      rateLimit: ReturnType<typeof getLastRateLimit>;
    }
  | { kind: "rate_limited"; quota: SubmissionQuotaStatus }
  | { kind: "unavailable" }
  | { kind: "no_linked_account" }
  | { kind: "not_author"; authorLogin: string };

export async function recordPullRequest(options: {
  supabase: SupabaseClient<Database>;
  admin: SupabaseClient<Database>;
  actorId: string;
  /** The caller's linked GitHub user id, or null when they have not linked one. */
  actorGithubUserId: number | null;
  reference: GitHubPullRequestRef;
  /** The GitHub read and the writer, injectable so the flow can be tested. */
  resolve?: typeof resolvePullRequest;
  record?: typeof upsertPullRequest;
}): Promise<RecordPullRequestResult> {
  const {
    supabase,
    admin,
    actorId,
    actorGithubUserId,
    reference,
    resolve = resolvePullRequest,
    record = upsertPullRequest,
  } = options;

  if (actorGithubUserId === null) {
    return { kind: "no_linked_account" };
  }

  // A row recorded inside the reuse window answers the paste as it stands, and
  // is not written back: the window is measured from the GitHub read, so a
  // cached answer that refreshed `last_synced_at` would keep a stale row inside
  // the window with no read behind it. The stored linked issue comes back with
  // it, so a repeated paste reports the same issue a fresh read would.
  const recent = await findRecentPullRequestRecord(supabase, reference);

  if (recent) {
    if (!ownsAttribution(recent, actorGithubUserId)) {
      return {
        kind: "not_author",
        authorLogin: recent.resolved.authorLogin,
      };
    }

    return {
      kind: "cached",
      pullRequestId: recent.pullRequestId,
      repositoryId: recent.repositoryId,
      resolved: recent.resolved,
      linkedIssue: recent.linkedIssue,
      rateLimit: getLastRateLimit(),
    };
  }

  // Reserve a quota slot only when we are about to call GitHub, so a cached
  // repeat or cached non-author lookup does not spend a slot while every
  // external read remains protected.
  const { data: slotReserved, error: slotError } = await admin.rpc(
    "reserve_github_ingestion_slot",
    { p_actor: actorId, p_limit: SUBMISSIONS_PER_HOUR },
  );

  if (slotError) {
    console.error("GitHub ingestion quota check failed", slotError);
    return { kind: "unavailable" };
  }

  if (slotReserved !== true) {
    let windowStartIso: string | null = null;
    let used: number | null = null;

    if (typeof admin.from === "function") {
      try {
        const { data: latestWindow } = await admin
          .from("github_ingestion_requests")
          .select("window_start, requests")
          .eq("user_id", actorId)
          .order("window_start", { ascending: false })
          .limit(1)
          .maybeSingle();

        windowStartIso = latestWindow?.window_start ?? null;
        used = latestWindow?.requests ?? null;
      } catch {
        // Fall back to the aligned fixed window if reading the counter fails.
      }
    }

    return {
      kind: "rate_limited",
      quota: buildRateLimitedQuota({
        windowStartIso,
        used,
        limit: SUBMISSIONS_PER_HOUR,
      }),
    };
  }

  // The read starts now, so this is the moment the evidence describes. Passing
  // it to the writer lets a slower, older request lose to a newer one instead of
  // restoring what GitHub said a moment earlier.
  const observedAt = new Date();
  const evidence = await resolve(reference);

  if (
    evidence.pullRequest.authorGithubUserId !== actorGithubUserId &&
    !(evidence.coauthors ?? []).includes(actorGithubUserId)
  ) {
    return {
      kind: "not_author",
      authorLogin: evidence.pullRequest.authorLogin,
    };
  }

  const upserted = await record(
    evidence.pullRequest,
    actorId,
    evidence.linkedIssue,
    observedAt,
    evidence.coauthors,
  );

  return {
    kind: "recorded",
    pullRequestId: upserted.pullRequestId,
    repositoryId: upserted.repositoryId,
    resolved: evidence.pullRequest,
    linkedIssue: summarize(evidence.linkedIssue),
    rateLimit: getLastRateLimit(),
  };
}

/**
 * The caller must be the pull request's author or one of its co-authors. A
 * co-author is an author for every read policy in the database, so the same
 * rule decides who may record it and who may claim it.
 */
function ownsAttribution(
  recent: { resolved: ResolvedPullRequest; coauthorGithubUserIds: number[] },
  actorGithubUserId: number,
): boolean {
  return (
    recent.resolved.authorGithubUserId === actorGithubUserId ||
    recent.coauthorGithubUserIds.includes(actorGithubUserId)
  );
}

/** The response carries the issue when there is one, and null otherwise. */
function summarize(evidence: LinkedIssueEvidence): LinkedIssueSummary | null {
  return evidence.status === "present" ? evidence.issue : null;
}
