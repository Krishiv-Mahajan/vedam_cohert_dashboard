import "server-only";

import { GitHubIngestionError } from "../../types/pull-requests";
import { getInstallationToken, readGitHubAppCredentials } from "./app-auth";

/**
 * The only place that talks to GitHub.
 *
 * Reads go out as the App installation when its credentials are configured, so
 * the quota is the App's and the audit log names the dashboard. Without them the
 * request is unauthenticated, which is enough to prove the flow locally and is
 * refused by GitHub for anything private. The rate limit is surfaced as a state
 * rather than hidden.
 *
 * A User-Agent is mandatory: GitHub rejects requests without one with a 403,
 * which would otherwise look like a rate limit and hide a configuration fault.
 */
const GITHUB_API_BASE = "https://api.github.com";

import { readRateLimit, type RateLimitSnapshot } from "./rate-limit";

export { readRateLimit };
export type { RateLimitSnapshot };

let lastRateLimit: RateLimitSnapshot | null = null;

/** The quota GitHub reported on the last request, for diagnostics and reports. */
export function getLastRateLimit(): RateLimitSnapshot | null {
  return lastRateLimit;
}
const GITHUB_REQUEST_TIMEOUT_MS = 10_000;
const GITHUB_USER_AGENT = "vedam-cohort-dashboard";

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

  // GitHub answers 403 for a rate limit and for a refusal alike. Only an
  // exhausted quota is a rate limit; anything else is a plain refusal.
  const remaining = headers.get("x-ratelimit-remaining");
  if (status === 429 || (status === 403 && remaining === "0")) {
    return new GitHubIngestionError("rate_limited");
  }

  return new GitHubIngestionError("unavailable");
}

async function authorizationHeader(): Promise<string | null> {
  const credentials = readGitHubAppCredentials();

  if (!credentials) {
    return null;
  }

  const { token } = await getInstallationToken(credentials);

  return `Bearer ${token}`;
}

export async function fetchGitHubJson<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    GITHUB_REQUEST_TIMEOUT_MS,
  );

  try {
    const authorization = await authorizationHeader();
    const response = await fetch(`${GITHUB_API_BASE}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": GITHUB_USER_AGENT,
        ...(authorization ? { Authorization: authorization } : {}),
      },
      signal: controller.signal,
      cache: "no-store",
    });

    lastRateLimit = readRateLimit(response.headers);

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
