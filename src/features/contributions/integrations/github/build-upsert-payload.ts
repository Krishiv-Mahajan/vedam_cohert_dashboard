import type { Database } from "@/types/database";
import type { ResolvedPullRequest } from "../../types/pull-requests";

type RepositoryInsert = Database["public"]["Tables"]["repositories"]["Insert"];
type PullRequestInsert =
  Database["public"]["Tables"]["pull_requests"]["Insert"];

/**
 * Payload builders kept separate from the writer so they can be tested without
 * a database. Timestamps are passed in rather than read from the clock, which
 * keeps the test deterministic.
 */
export function buildRepositoryUpsert(
  row: ResolvedPullRequest,
  syncedAt: string,
): RepositoryInsert {
  return {
    github_repo_id: row.repository.githubRepoId,
    full_name: row.repository.fullName,
    html_url: row.repository.htmlUrl,
    is_archived: row.repository.isArchived,
    sync_status: "ok",
    last_synced_at: syncedAt,
    last_sync_error: null,
  };
}

export function buildPullRequestUpsert(
  row: ResolvedPullRequest,
  repositoryId: string,
  syncedAt: string,
): PullRequestInsert {
  return {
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
    sync_status: "ok",
    last_synced_at: syncedAt,
    last_sync_error: null,
  };
}
