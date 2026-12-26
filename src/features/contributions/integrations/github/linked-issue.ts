import "server-only";

import type { GitHubPullRequestRef } from "../../types/pull-requests";
import { fetchGitHubJson } from "./client";

/**
 * The issue a pull request closes.
 *
 * A claim is credited against the issue it resolves, and a curated issue is
 * identified by its number in the same repository, so the number has to come
 * from what the pull request itself says. GitHub's own convention is a closing
 * keyword in the body: Closes #12, Fixes #12, Resolves #12.
 *
 * A cross-repository reference (Closes other/repo#12) is deliberately not
 * accepted: the number would be resolved against the wrong repository.
 */
export { parseLinkedIssueNumber } from "./linked-issue-parse";

export interface LinkedIssueSummary {
  number: number;
  title: string;
  state: string;
}

/**
 * What the last read established about the issue a pull request closes.
 *
 * `present` carries the issue GitHub returned. `absent` is a confirmed answer:
 * the pull request names no issue, or the number it names is not an issue.
 * `unknown` is a read that failed, so nothing was learned about the issue
 * itself. It still carries the number the pull request body named, because a
 * body that now points at #14 has stopped referring to a stored summary of #12
 * even when the #14 fetch failed.
 */
export type LinkedIssueEvidence =
  | { status: "present"; issue: LinkedIssueSummary }
  | { status: "absent" }
  | { status: "unknown"; number: number | null };

interface GitHubIssuePayload {
  number?: unknown;
  title?: unknown;
  state?: unknown;
  pull_request?: unknown;
}

export async function fetchLinkedIssueSummary(
  ref: GitHubPullRequestRef,
  issueNumber: number,
): Promise<LinkedIssueSummary | null> {
  const payload = await fetchGitHubJson<GitHubIssuePayload>(
    `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/issues/${issueNumber}`,
  );

  // GitHub answers the issues endpoint for pull requests too; a number that
  // points at another pull request is not the issue this one closes.
  if (payload.pull_request) {
    return null;
  }

  return {
    number: typeof payload.number === "number" ? payload.number : issueNumber,
    title: typeof payload.title === "string" ? payload.title : "",
    state: typeof payload.state === "string" ? payload.state : "unknown",
  };
}
