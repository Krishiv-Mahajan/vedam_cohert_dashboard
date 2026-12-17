import type { Database } from "@/types/database";
import type { ResolvedPullRequest } from "../../types/pull-requests";
import type { LinkedIssueSummary } from "./linked-issue";

type RepositoryInsert = Database["public"]["Tables"]["repositories"]["Insert"];
type RepositoryUpdate = Database["public"]["Tables"]["repositories"]["Update"];
type PullRequestInsert =
  Database["public"]["Tables"]["pull_requests"]["Insert"];
type PullRequestUpdate =
  Database["public"]["Tables"]["pull_requests"]["Update"];

/**
 * Payload builders kept separate from the writer so they can be tested without
 * a database. Timestamps are passed in rather than read from the clock, which
 * keeps the test deterministic.
 *
 * `insert` seeds the sync state for a row this flow creates. `sync` refreshes
 * the GitHub facts on a row that already exists and deliberately leaves
 * `sync_status` and `last_sync_error` alone: those describe the integration's
 * own health and may have been set by staff or by a scheduled sync, so a
 * member pasting a URL must not overwrite them.
 */
export type UpsertMode = "insert" | "sync";

export function buildRepositoryUpsert(
  row: ResolvedPullRequest,
  syncedAt: string,
  mode: UpsertMode = "insert",
): RepositoryInsert & RepositoryUpdate {
  const payload: RepositoryInsert & RepositoryUpdate = {
    github_repo_id: row.repository.githubRepoId,
    full_name: row.repository.fullName,
    html_url: row.repository.htmlUrl,
    is_archived: row.repository.isArchived,
    is_public: row.repository.isPublic,
    last_synced_at: syncedAt,
  };

  if (mode === "insert") {
    payload.sync_status = "ok";
    payload.last_sync_error = null;
  }

  return payload;
}

export function buildPullRequestUpsert(
  row: ResolvedPullRequest,
  repositoryId: string,
  syncedAt: string,
  mode: UpsertMode = "insert",
  linkedIssue: LinkedIssueSummary | null = null,
): PullRequestInsert & PullRequestUpdate {
  const payload: PullRequestInsert & PullRequestUpdate = {
    repository_id: repositoryId,
    github_pr_id: row.githubPrId,
    number: row.number,
    title: row.title,
    html_url: row.htmlUrl,
    author_github_user_id: row.authorGithubUserId,
    state: row.state,
    merged_at: row.mergedAt,
    closed_at: row.closedAt,
    merge_commit_sha: row.mergeCommitSha,
    last_synced_at: syncedAt,
  };

  if (mode === "insert") {
    payload.sync_status = "ok";
    payload.last_sync_error = null;
  }

  // The issue the pull request closes is stored with it, so a later read from
  // our own rows reports the same issue a fresh GitHub read would.
  if (linkedIssue) {
    payload.linked_issue = {
      number: linkedIssue.number,
      title: linkedIssue.title,
      state: linkedIssue.state,
    };
  }

  return payload;
}
