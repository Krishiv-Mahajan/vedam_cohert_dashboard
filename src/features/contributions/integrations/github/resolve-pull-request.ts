import "server-only";

import {
  GitHubIngestionError,
  type GitHubPullRequestRef,
  type ResolvedPullRequest,
} from "../../types/pull-requests";
import { fetchGitHubJson } from "./client";
import { resolveCoauthorIds } from "./coauthors";
import {
  toResolvedPullRequest,
  type GitHubPullRequestPayload,
} from "./map-pull-request";
import {
  fetchLinkedIssueSummary,
  parseLinkedIssueNumber,
  type LinkedIssueEvidence,
} from "./linked-issue";

/**
 * Reads one pull request from GitHub and normalizes it into the shape the
 * database expects. It records evidence only: nothing here approves a claim or
 * issues a reward.
 */
export interface ResolvedEvidence {
  pullRequest: ResolvedPullRequest;
  linkedIssue: LinkedIssueEvidence;
  /**
   * The co-author ids the commits name, or null when the commit read failed.
   * Null is not "none": it means nothing was learned, so the stored rows are
   * left alone rather than cleared.
   */
  coauthors: number[] | null;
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
  const coauthors = await readCoauthors(ref, pullRequest.authorGithubUserId);

  const issueNumber = parseLinkedIssueNumber(
    typeof payload.body === "string" ? payload.body : null,
  );

  if (issueNumber === null) {
    // The pull request itself names no issue. That is an answer, not a gap.
    return { pullRequest, linkedIssue: { status: "absent" }, coauthors };
  }

  try {
    const issue = await fetchLinkedIssueSummary(ref, issueNumber);

    // GitHub answered. A number that resolves to another pull request names no
    // issue, which is the same confirmed absence as naming none at all.
    return {
      pullRequest,
      linkedIssue: issue ? { status: "present", issue } : { status: "absent" },
      coauthors,
    };
  } catch {
    // The read failed, so nothing was learned about the issue. Ingestion still
    // succeeds: the pull request is the evidence and the issue is context. The
    // unknown state keeps whatever was stored rather than clearing it.
    return {
      pullRequest,
      linkedIssue: { status: "unknown", number: issueNumber },
      coauthors,
    };
  }
}

/**
 * Co-authors are evidence about the pull request, so a failure to read them
 * must not fail the ingestion: the pull request itself is the evidence. A
 * failed read reports null, which the writer treats as "say nothing" rather
 * than "there are none".
 */
async function readCoauthors(
  ref: GitHubPullRequestRef,
  authorGithubUserId: number,
): Promise<number[] | null> {
  try {
    return await resolveCoauthorIds(ref, authorGithubUserId);
  } catch {
    return null;
  }
}
