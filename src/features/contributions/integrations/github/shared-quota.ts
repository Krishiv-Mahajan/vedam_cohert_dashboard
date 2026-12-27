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

export interface SubmissionQuotaStatus {
  limit: number;
  remaining: number;
  resetAt: string;
  retryAfterSeconds: number;
}

/**
 * Matches the epoch-aligned fixed window used by
 * `public.reserve_github_ingestion_slot`.
 */
export function computeFixedQuotaWindow(
  now: Date = new Date(),
  windowMinutes: number = SUBMISSION_WINDOW_MINUTES,
): { windowStart: string; resetAt: string; retryAfterSeconds: number } {
  const windowMs = windowMinutes * 60 * 1000;
  const nowMs = now.getTime();
  const windowStartMs = Math.floor(nowMs / windowMs) * windowMs;
  const resetAtMs = windowStartMs + windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));

  return {
    windowStart: new Date(windowStartMs).toISOString(),
    resetAt: new Date(resetAtMs).toISOString(),
    retryAfterSeconds,
  };
}

export function buildRateLimitedQuota(options?: {
  now?: Date;
  windowStartIso?: string | null;
  used?: number | null;
  limit?: number;
  windowMinutes?: number;
}): SubmissionQuotaStatus {
  const now = options?.now ?? new Date();
  const limit = options?.limit ?? SUBMISSIONS_PER_HOUR;
  const windowMinutes = options?.windowMinutes ?? SUBMISSION_WINDOW_MINUTES;
  const windowMs = windowMinutes * 60 * 1000;

  const parsedWindowStartMs = options?.windowStartIso
    ? Date.parse(options.windowStartIso)
    : Number.NaN;

  if (
    !Number.isNaN(parsedWindowStartMs) &&
    parsedWindowStartMs + windowMs > now.getTime()
  ) {
    const resetAtMs = parsedWindowStartMs + windowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAtMs - now.getTime()) / 1000),
    );
    const remaining =
      options?.used !== null && options?.used !== undefined
        ? Math.max(0, limit - options.used)
        : 0;
    return {
      limit,
      remaining,
      resetAt: new Date(resetAtMs).toISOString(),
      retryAfterSeconds,
    };
  }

  const window = computeFixedQuotaWindow(now, windowMinutes);
  return {
    limit,
    remaining: 0,
    resetAt: window.resetAt,
    retryAfterSeconds: window.retryAfterSeconds,
  };
}

export function formatQuotaResetTimeIst(resetAt: string): string {
  const parsed = Date.parse(resetAt);
  if (Number.isNaN(parsed)) {
    return "";
  }
  const time = new Date(parsed).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
  return `${time} IST`;
}

export function formatRetryDuration(retryAfterSeconds: number): string {
  if (retryAfterSeconds < 60) {
    return "under a minute";
  }
  if (retryAfterSeconds < 120) {
    return "1 minute";
  }
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `${minutes} minutes`;
}

export function formatRateLimitMessage(quota: SubmissionQuotaStatus): string {
  const resetLabel = formatQuotaResetTimeIst(quota.resetAt);
  const waitLabel = formatRetryDuration(quota.retryAfterSeconds);
  const when = resetLabel ? `${resetLabel} (in ${waitLabel})` : waitLabel;
  return `Hourly pull request limit reached (${quota.remaining} of ${quota.limit} remaining). Try again at ${when}.`;
}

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
