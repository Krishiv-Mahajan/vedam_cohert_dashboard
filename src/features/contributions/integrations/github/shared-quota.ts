import type {
  PullRequestState,
  ResolvedPullRequest,
} from "../../types/pull-requests";

/**
 * How the shared GitHub quota is protected, kept free of server imports so the
 * rules can be tested without a database or a network.
 *
 * The quota belongs to the programme, not to the member: one person pasting
 * links in a loop can starve everyone else, and a repeated paste of the same
 * pull request should cost nothing at all.
 */
export const RECENT_RESULT_TTL_MINUTES = 10;
export const SUBMISSIONS_PER_HOUR = 10;
export const SUBMISSION_WINDOW_MINUTES = 60;

export function isRecentResult(
  lastSyncedAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!lastSyncedAt) {
    return false;
  }

  const syncedAt = Date.parse(lastSyncedAt);

  if (Number.isNaN(syncedAt)) {
    return false;
  }

  const ageMs = now.getTime() - syncedAt;

  if (ageMs < 0) {
    return false;
  }

  return ageMs <= RECENT_RESULT_TTL_MINUTES * 60 * 1000;
}

export function submissionLimitReached(
  recentCount: number,
  limit: number = SUBMISSIONS_PER_HOUR,
): boolean {
  return recentCount >= limit;
}

export function submissionWindowStart(now: Date = new Date()): string {
  return new Date(
    now.getTime() - SUBMISSION_WINDOW_MINUTES * 60 * 1000,
  ).toISOString();
}

export interface StoredPullRequestRow {
  githubPrId: number;
  number: number;
  title: string;
  htmlUrl: string;
  authorGithubUserId: number;
  state: PullRequestState;
  mergedAt: string | null;
  closedAt: string | null;
  mergeCommitSha: string | null;
  lastSyncedAt: string | null;
}

export interface StoredRepositoryRow {
  githubRepoId: number;
  fullName: string;
  htmlUrl: string;
  isArchived: boolean;
}

/**
 * The stored row carries no author login: it was never part of the evidence, and
 * the login is display only. It stays empty rather than inventing one.
 */
export function toResolvedFromStored(
  row: StoredPullRequestRow,
  repository: StoredRepositoryRow,
): ResolvedPullRequest {
  return {
    githubPrId: row.githubPrId,
    number: row.number,
    title: row.title,
    htmlUrl: row.htmlUrl,
    authorGithubUserId: row.authorGithubUserId,
    authorLogin: "",
    state: row.state,
    mergedAt: row.mergedAt,
    closedAt: row.closedAt,
    mergeCommitSha: row.mergeCommitSha,
    repository: { ...repository, isPublic: true },
  };
}
