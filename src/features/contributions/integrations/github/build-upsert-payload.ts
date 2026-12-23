import type { Database } from "@/types/database";
import type { ResolvedPullRequest } from "../../types/pull-requests";
import type { LinkedIssueEvidence } from "./linked-issue";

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

/**
 * The pull request payload the evidence writer receives.
 *
 * `linked_issue_state` is not a column. It carries what the read established
 * about the issue, so the writer can tell a confirmed absence, which clears the
 * stored issue, from a failed read, which must leave it alone.
 */
export type PullRequestEvidencePayload = PullRequestInsert &
  PullRequestUpdate & {
    linked_issue_state?: LinkedIssueEvidence["status"];
    /**
     * Not a column: the co-author ids the commit read found. The key is present
     * only when the read succeeded, so the writer can tell a confirmed empty
     * list, which clears the stored co-authors, from a failed read, which must
     * leave them alone.
     */
    coauthors?: number[];
  };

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
  linkedIssue: LinkedIssueEvidence = { status: "unknown", number: null },
  coauthors: number[] | null = null,
): PullRequestEvidencePayload {
  const payload: PullRequestEvidencePayload = {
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
  // our own rows reports the same issue a fresh GitHub read would. A confirmed
  // absence is written as an explicit null; an unknown read says nothing, and
  // the writer keeps whatever was stored.
  if (linkedIssue.status === "present") {
    payload.linked_issue = {
      number: linkedIssue.issue.number,
      title: linkedIssue.issue.title,
      state: linkedIssue.issue.state,
    };
    payload.linked_issue_number = linkedIssue.issue.number;
  } else if (linkedIssue.status === "absent") {
    payload.linked_issue = null;
    payload.linked_issue_number = null;
  } else {
    // A failed read says nothing about the issue, but it does say which issue
    // the pull request now points at. Storing that number is what stops a later
    // cache hit from reporting the previous issue as the current one.
    payload.linked_issue_number = linkedIssue.number;
  }

  payload.linked_issue_state = linkedIssue.status;

  // Null means the commit read failed, so the key is left out and the writer
  // keeps what it already has.
  if (coauthors !== null) {
    payload.coauthors = coauthors;
  }

  return payload;
}
