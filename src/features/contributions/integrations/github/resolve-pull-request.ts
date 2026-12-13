import "server-only";

import {
  type GitHubPullRequestRef,
  type ResolvedPullRequest,
} from "../../types/pull-requests";
import { fetchGitHubJson } from "./client";
import {
  toResolvedPullRequest,
  type GitHubPullRequestPayload,
} from "./map-pull-request";

/**
 * Reads one pull request from GitHub and normalizes it into the shape the
 * database expects. It records evidence only: nothing here approves a claim or
 * issues a reward.
 */
export async function resolvePullRequest(
  ref: GitHubPullRequestRef,
): Promise<ResolvedPullRequest> {
  const payload = await fetchGitHubJson<GitHubPullRequestPayload>(
    `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/pulls/${ref.number}`,
  );

  return toResolvedPullRequest(payload);
}
