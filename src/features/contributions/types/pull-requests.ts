import { z } from "zod";
import type { Database } from "@/types/database";

/**
 * Types and schemas for F12 pull request ingestion.
 *
 * A GitHub pull request is evidence, never an award: nothing in this module
 * authorizes XP or VC. The ingestion path only records what GitHub says, so a
 * later claim can reference it.
 */

export type PullRequestState =
  Database["public"]["Enums"]["pull_request_state"];
export type SyncStatus = Database["public"]["Enums"]["sync_status"];

export const PULL_REQUEST_URL_MAX_LENGTH = 500;

export const ingestPullRequestInputSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "Paste a GitHub pull request URL.")
    .max(
      PULL_REQUEST_URL_MAX_LENGTH,
      "That URL is longer than a GitHub pull request URL can be.",
    ),
});

export type IngestPullRequestInput = z.input<
  typeof ingestPullRequestInputSchema
>;

export interface GitHubPullRequestRef {
  owner: string;
  repo: string;
  number: number;
}

export interface GitHubRepositoryIdentity {
  githubRepoId: number;
  fullName: string;
  htmlUrl: string;
  isArchived: boolean;
  /** Evidence is recorded from public repositories only. */
  isPublic: boolean;
}

export interface ResolvedPullRequest {
  githubPrId: number;
  number: number;
  title: string;
  htmlUrl: string;
  authorGithubUserId: number;
  authorLogin: string;
  state: PullRequestState;
  mergedAt: string | null;
  closedAt: string | null;
  mergeCommitSha: string | null;
  repository: GitHubRepositoryIdentity;
}

export type GitHubIngestionFailure =
  | "invalid_url"
  | "not_found"
  | "gone"
  | "rate_limited"
  | "unavailable"
  | "not_public";

/** Plain sentences. These reach a learner, so they never name an internal state. */
export const GITHUB_FAILURE_MESSAGES: Record<GitHubIngestionFailure, string> = {
  invalid_url: "That does not look like a GitHub pull request URL.",
  not_found:
    "GitHub could not find that pull request. Check the URL, or whether the repository is private.",
  gone: "That pull request is no longer available on GitHub.",
  rate_limited:
    "GitHub is rate limiting this dashboard right now. Try again in a few minutes.",
  unavailable: "GitHub did not answer. Try again in a moment.",
  not_public:
    "Only public repositories can be recorded as evidence. This repository is private.",
};

export const GITHUB_FAILURE_STATUS: Record<GitHubIngestionFailure, number> = {
  invalid_url: 400,
  not_found: 404,
  gone: 410,
  rate_limited: 429,
  unavailable: 502,
  not_public: 422,
};

export function isAlreadyRecordedResponse(response: {
  kind?: string;
  alreadyRecorded?: boolean;
}): boolean {
  return response.alreadyRecorded === true || response.kind === "cached";
}

/**
 * What the ingestion route answers with, as the record form reads it.
 *
 * One response can describe a record and a refusal at the same time only in the
 * sense that the quota is already spent: a paste answered from our own rows
 * performs no GitHub read, so the route returns it before reserving a slot.
 */
export interface PullRequestIngestResponse {
  ok: boolean;
  kind?: "recorded" | "cached";
  alreadyRecorded?: boolean;
  pullRequestId?: string;
  code?: string;
  message?: string;
  htmlUrl?: string;
  number?: number;
  title?: string;
  state?: string;
  linkedIssue?: { number: number; title: string } | null;
  remaining?: number;
  limit?: number;
  resetAt?: string;
  retryAfterSeconds?: number;
}

export type PullRequestIngestOutcome =
  "already_recorded" | "recorded" | "rate_limited" | "failed";

/** The quota carries enough detail to tell the member when to come back. */
export function hasQuotaDetails(response: {
  remaining?: number;
  resetAt?: string;
  retryAfterSeconds?: number;
}): boolean {
  return (
    response.remaining !== undefined ||
    Boolean(response.resetAt) ||
    response.retryAfterSeconds !== undefined
  );
}

/**
 * Which answer the member sees, in order of precedence.
 *
 * 1. Already recorded: a repeat answered from our own rows. It wins over the
 *    hourly limit, because that paste needed no GitHub read and spent no slot,
 *    so there is nothing refused and nothing to retry (R12.1: repeated events
 *    create one contribution record). Telling the member to wait would be false
 *    about their own record.
 * 2. Recorded: the paste was accepted as a new record.
 * 3. Rate limited: refused before any GitHub read, with the wait when known.
 * 4. Failed: everything else, shown with the server's own sentence.
 */
export function describePullRequestIngestOutcome(
  response: PullRequestIngestResponse,
): PullRequestIngestOutcome {
  if (response.ok && isAlreadyRecordedResponse(response)) {
    return "already_recorded";
  }

  if (response.ok) {
    return "recorded";
  }

  if (response.code === "rate_limited" && hasQuotaDetails(response)) {
    return "rate_limited";
  }

  return "failed";
}

export class GitHubIngestionError extends Error {
  readonly failure: GitHubIngestionFailure;

  constructor(failure: GitHubIngestionFailure, message?: string) {
    super(message ?? GITHUB_FAILURE_MESSAGES[failure]);
    this.name = "GitHubIngestionError";
    this.failure = failure;
  }
}
