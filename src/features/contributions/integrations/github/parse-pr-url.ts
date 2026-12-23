import {
  PULL_REQUEST_URL_MAX_LENGTH,
  type GitHubPullRequestRef,
} from "../../types/pull-requests";

/**
 * Reads a GitHub pull request URL. Pure and synchronous so it can be tested
 * without a network or a database.
 *
 * Accepts https://github.com/<owner>/<repo>/pull/<n>, with an optional trailing
 * slash. A query string or fragment is stripped first, because browsers copy
 * both (`?w=1`, `#discussion_r123`) and they do not change which pull request
 * the link points at. Everything else is rejected: http, other hosts, issue
 * URLs, and any trailing path such as `/files`, which points at part of a pull
 * request rather than the pull request itself.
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

  const withoutQuery = trimmed.split("#")[0].split("?")[0];
  const match = PULL_REQUEST_URL_PATTERN.exec(withoutQuery);
  if (!match) {
    return null;
  }

  const number = Number.parseInt(match[3], 10);
  if (!Number.isSafeInteger(number) || number <= 0) {
    return null;
  }

  return { owner: match[1], repo: match[2], number };
}
