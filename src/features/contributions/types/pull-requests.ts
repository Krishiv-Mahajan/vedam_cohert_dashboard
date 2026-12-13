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
  "invalid_url" | "not_found" | "gone" | "rate_limited" | "unavailable";

/** Plain sentences. These reach a learner, so they never name an internal state. */
export const GITHUB_FAILURE_MESSAGES: Record<GitHubIngestionFailure, string> = {
  invalid_url: "That does not look like a GitHub pull request URL.",
  not_found:
    "GitHub could not find that pull request. Check the URL, or whether the repository is private.",
  gone: "That pull request is no longer available on GitHub.",
  rate_limited:
    "GitHub is rate limiting this dashboard right now. Try again in a few minutes.",
  unavailable: "GitHub did not answer. Try again in a moment.",
};

export const GITHUB_FAILURE_STATUS: Record<GitHubIngestionFailure, number> = {
  invalid_url: 400,
  not_found: 404,
  gone: 410,
  rate_limited: 429,
  unavailable: 502,
};

export class GitHubIngestionError extends Error {
  readonly failure: GitHubIngestionFailure;

  constructor(failure: GitHubIngestionFailure, message?: string) {
    super(message ?? GITHUB_FAILURE_MESSAGES[failure]);
    this.name = "GitHubIngestionError";
    this.failure = failure;
  }
}
