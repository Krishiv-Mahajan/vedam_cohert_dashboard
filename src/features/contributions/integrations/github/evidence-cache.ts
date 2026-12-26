import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import type {
  GitHubPullRequestRef,
  ResolvedPullRequest,
} from "../../types/pull-requests";
import type { LinkedIssueSummary } from "./linked-issue";
import { isRecentResult, toResolvedFromStored } from "./shared-quota";

/**
 * Answers a repeated paste from our own rows instead of asking GitHub again.
 *
 * Every submission used to cost a GitHub request even when the same member had
 * pasted the same URL a minute earlier, and the quota is shared across the whole
 * programme. A row recorded inside the reuse window is fresh enough to answer
 * with: pull request facts change when the pull request changes, not on a paste.
 */
export type RecentPullRequest = {
  pullRequestId: string;
  repositoryId: string;
  resolved: ResolvedPullRequest;
  linkedIssue: LinkedIssueSummary | null;
  /** The co-author ids recorded for the row, so a co-author can reuse it. */
  coauthorGithubUserIds: number[];
};

export async function findRecentPullRequest(
  supabase: SupabaseClient<Database>,
  ref: GitHubPullRequestRef,
  now: Date = new Date(),
): Promise<ResolvedPullRequest | null> {
  const recent = await findRecentPullRequestRecord(supabase, ref, now);

  return recent?.resolved ?? null;
}

/**
 * The same lookup, keeping the row ids so a caller can answer a repeat without
 * writing the row back. A cache hit must not refresh `last_synced_at`: a rewrite
 * on every paste would keep a stale row inside the reuse window with no GitHub
 * read behind it, and the window would never close.
 */
export async function findRecentPullRequestRecord(
  supabase: SupabaseClient<Database>,
  ref: GitHubPullRequestRef,
  now: Date = new Date(),
): Promise<RecentPullRequest | null> {
  const fullName = `${ref.owner}/${ref.repo}`;

  const { data: repository, error: repositoryError } = await supabase
    .from("repositories")
    .select("id, github_repo_id, full_name, html_url, is_archived")
    .eq("full_name", fullName)
    .eq("is_public", true)
    .maybeSingle();

  if (repositoryError || !repository) {
    return null;
  }

  const { data: pullRequest, error: pullRequestError } = await supabase
    .from("pull_requests")
    .select(
      "id, repository_id, github_pr_id, number, title, html_url, author_github_user_id, state, merged_at, closed_at, merge_commit_sha, last_synced_at, linked_issue, linked_issue_number, linked_issue_state, pull_request_coauthors ( github_user_id )",
    )
    .eq("repository_id", repository.id)
    .eq("number", ref.number)
    .maybeSingle();

  if (pullRequestError || !pullRequest) {
    return null;
  }

  if (!isRecentResult(pullRequest.last_synced_at, now)) {
    return null;
  }

  const resolved = toResolvedFromStored(
    {
      githubPrId: pullRequest.github_pr_id,
      number: pullRequest.number,
      title: pullRequest.title,
      htmlUrl: pullRequest.html_url,
      authorGithubUserId: pullRequest.author_github_user_id,
      state: pullRequest.state,
      mergedAt: pullRequest.merged_at,
      closedAt: pullRequest.closed_at,
      mergeCommitSha: pullRequest.merge_commit_sha,
      lastSyncedAt: pullRequest.last_synced_at,
    },
    {
      githubRepoId: repository.github_repo_id,
      fullName: repository.full_name,
      htmlUrl: repository.html_url,
      isArchived: repository.is_archived,
    },
  );

  return {
    pullRequestId: pullRequest.id,
    repositoryId: repository.id,
    resolved,
    linkedIssue: currentLinkedIssue(pullRequest),
    coauthorGithubUserIds: readCoauthorIds(pullRequest.pull_request_coauthors),
  };
}

/**
 * The co-author ids on the stored row. The read policy already limits the pull
 * request to its author or a co-author, so an unrelated caller never gets this
 * far; the ids are returned so the gate can make that decision explicit rather
 * than relying on the row being visible.
 */
function readCoauthorIds(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((row) =>
      row && typeof row === "object"
        ? (row as { github_user_id?: unknown }).github_user_id
        : null,
    )
    .filter((id): id is number => typeof id === "number");
}

/**
 * The stored issue, but only while it is current.
 *
 * A stored summary describes the issue the last successful read saw. If that
 * read failed, or the pull request now names a different issue, the summary is
 * history rather than the answer, and a cache hit must not present it as though
 * it were current.
 */
function currentLinkedIssue(row: {
  linked_issue: unknown;
  linked_issue_number: number | null;
  linked_issue_state: string | null;
}): LinkedIssueSummary | null {
  if (row.linked_issue_state !== "present") {
    return null;
  }

  const summary = toLinkedIssueSummary(row.linked_issue);

  if (!summary) {
    return null;
  }

  if (
    row.linked_issue_number !== null &&
    summary.number !== row.linked_issue_number
  ) {
    return null;
  }

  return summary;
}

/**
 * The stored linked issue, if the row has one. Anything that is not a complete
 * summary is treated as absent rather than passed on half-filled.
 */
function toLinkedIssueSummary(value: unknown): LinkedIssueSummary | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const candidate = value as Record<string, unknown>;

  if (
    typeof candidate.number !== "number" ||
    typeof candidate.title !== "string" ||
    typeof candidate.state !== "string"
  ) {
    return null;
  }

  return {
    number: candidate.number,
    title: candidate.title,
    state: candidate.state,
  };
}
