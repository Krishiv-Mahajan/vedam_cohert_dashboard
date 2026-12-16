import "server-only";

import {
  GitHubIngestionError,
  type GitHubPullRequestRef,
  type ResolvedPullRequest,
} from "../../types/pull-requests";
import { fetchGitHubJson } from "./client";
import {
  toResolvedPullRequest,
  type GitHubPullRequestPayload,
} from "./map-pull-request";
import {
  fetchLinkedIssueSummary,
  parseLinkedIssueNumber,
  type LinkedIssueSummary,
} from "./linked-issue";

/**
 * Reads one pull request from GitHub and normalizes it into the shape the
 * database expects. It records evidence only: nothing here approves a claim or
 * issues a reward.
 */
export interface ResolvedEvidence {
  pullRequest: ResolvedPullRequest;
  linkedIssue: LinkedIssueSummary | null;
}

export async function resolvePullRequest(
  ref: GitHubPullRequestRef,
): Promise<ResolvedEvidence> {
  const payload = await fetchGitHubJson<GitHubPullRequestPayload>(
    `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/pulls/${ref.number}`,
  );

  const pullRequest = toResolvedPullRequest(payload);

  if (!pullRequest.repository.isPublic) {
    throw new GitHubIngestionError(
      "not_public",
      "Only public repositories can be recorded as evidence.",
    );
  }
  const issueNumber = parseLinkedIssueNumber(
    typeof payload.body === "string" ? payload.body : null,
  );

  if (issueNumber === null) {
    return { pullRequest, linkedIssue: null };
  }

  try {
    const linkedIssue = await fetchLinkedIssueSummary(ref, issueNumber);
    return { pullRequest, linkedIssue };
  } catch {
    // A missing or unreadable issue is not a failed ingestion: the pull request
    // is the evidence, and the issue is context.
    return { pullRequest, linkedIssue: null };
  }
}
