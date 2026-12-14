import {
  PULL_REQUEST_URL_MAX_LENGTH,
  type GitHubPullRequestRef,
} from "../../types/pull-requests";

/**
 * Reads a GitHub pull request URL. Pure and synchronous so it can be tested
 * without a network or a database.
 *
 * Accepts exactly https://github.com/<owner>/<repo>/pull/<n>, with an optional
 * trailing slash. Everything else is rejected: http, other hosts, issue URLs,
 * tabs inside a pull request, and any trailing path, query or fragment. A
 * pasted URL that points at part of a pull request is not the pull request.
 */
const PULL_REQUEST_URL_PATTERN =
  /^https:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)\/pull\/(\d+)\/?$/;

export function parsePullRequestUrl(
  value: unknown,
): GitHubPullRequestRef | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > PULL_REQUEST_URL_MAX_LENGTH) {
    return null;
  }

  const match = PULL_REQUEST_URL_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }

  const number = Number.parseInt(match[3], 10);
  if (!Number.isSafeInteger(number) || number <= 0) {
    return null;
  }

  return { owner: match[1], repo: match[2], number };
}
