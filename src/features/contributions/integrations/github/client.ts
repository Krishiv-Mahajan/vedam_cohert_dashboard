import "server-only";

import { GitHubIngestionError } from "../../types/pull-requests";

/**
 * The only place that talks to GitHub. Unauthenticated on purpose: no token
 * exists for this repository yet, and an unauthenticated read is enough to
 * prove the flow. The rate limit is surfaced as a state rather than hidden.
 */
const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_REQUEST_TIMEOUT_MS = 10_000;

function failureForStatus(
  status: number,
  headers: Headers,
): GitHubIngestionError {
  if (status === 404) {
    return new GitHubIngestionError("not_found");
  }
  if (status === 410) {
    return new GitHubIngestionError("gone");
  }
  if (
    status === 403 ||
    status === 429 ||
    headers.get("x-ratelimit-remaining") === "0"
  ) {
    return new GitHubIngestionError("rate_limited");
  }
  return new GitHubIngestionError("unavailable");
}

export async function fetchGitHubJson<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    GITHUB_REQUEST_TIMEOUT_MS,
  );

  try {
    const response = await fetch(`${GITHUB_API_BASE}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      throw failureForStatus(response.status, response.headers);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof GitHubIngestionError) {
      throw error;
    }
    throw new GitHubIngestionError("unavailable");
  } finally {
    clearTimeout(timeout);
  }
}
