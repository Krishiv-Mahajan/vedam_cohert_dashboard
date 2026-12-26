import {
  GitHubIngestionError,
  type GitHubRepositoryIdentity,
  type PullRequestState,
  type ResolvedPullRequest,
} from "../../types/pull-requests";

/**
 * The subset of the GitHub pull request payload this dashboard reads. Every
 * field is unknown until it is checked, because the response is external data.
 */
export interface GitHubPullRequestPayload {
  id?: unknown;
  number?: unknown;
  title?: unknown;
  html_url?: unknown;
  state?: unknown;
  merged?: unknown;
  merged_at?: unknown;
  closed_at?: unknown;
  merge_commit_sha?: unknown;
  body?: unknown;
  user?: { id?: unknown; login?: unknown } | null;
  base?: {
    repo?: {
      id?: unknown;
      full_name?: unknown;
      html_url?: unknown;
      archived?: unknown;
      private?: unknown;
      visibility?: unknown;
    } | null;
  } | null;
}

/**
 * A closed pull request is not a merged one. Only merged_at proves a merge,
 * which is the same rule the pull_requests table enforces with a check
 * constraint, so the two can never disagree.
 */
export function mapPullRequestState(payload: {
  state: string;
  merged?: boolean | null;
  merged_at?: string | null;
}): PullRequestState {
  // merged_at is the only proof. GitHub sets merged: true only alongside a
  // merge commit, but the flag alone is not evidence, and the table's check
  // constraint rejects merged without merged_at.
  if (payload.merged_at) {
    return "merged";
  }
  return payload.state === "closed" ? "closed" : "open";
}

/**
 * GitHub URLs are stored and later rendered as links, so they are checked to
 * be https on github.com rather than trusted because GitHub sent them.
 */
function asGitHubUrl(value: unknown): string | null {
  const text = asNonEmptyString(value);
  if (!text) {
    return null;
  }
  try {
    const url = new URL(text);
    if (url.protocol !== "https:") {
      return null;
    }
    if (url.hostname !== "github.com" && url.hostname !== "www.github.com") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function asPositiveInteger(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    return null;
  }
  return value;
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asIsoTimestamp(value: unknown): string | null {
  const text = asNonEmptyString(value);
  if (!text) {
    return null;
  }
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

export function toResolvedPullRequest(
  payload: GitHubPullRequestPayload,
): ResolvedPullRequest {
  const githubPrId = asPositiveInteger(payload.id);
  const number = asPositiveInteger(payload.number);
  const title = asNonEmptyString(payload.title);
  const htmlUrl = asGitHubUrl(payload.html_url);
  const authorGithubUserId = asPositiveInteger(payload.user?.id);
  const authorLogin = asNonEmptyString(payload.user?.login);
  const repository = payload.base?.repo;
  const repositoryId = asPositiveInteger(repository?.id);
  const repositoryFullName = asNonEmptyString(repository?.full_name);
  const repositoryHtmlUrl = asGitHubUrl(repository?.html_url);
  const state = asNonEmptyString(payload.state);

  if (
    githubPrId === null ||
    number === null ||
    title === null ||
    htmlUrl === null ||
    authorGithubUserId === null ||
    authorLogin === null ||
    repositoryId === null ||
    repositoryFullName === null ||
    repositoryHtmlUrl === null ||
    state === null
  ) {
    throw new GitHubIngestionError(
      "unavailable",
      "GitHub returned a pull request this dashboard cannot read.",
    );
  }

  const repositoryIdentity: GitHubRepositoryIdentity = {
    githubRepoId: repositoryId,
    fullName: repositoryFullName,
    htmlUrl: repositoryHtmlUrl,
    isArchived: repository?.archived === true,
    // Evidence is recorded from public repositories only. GitHub reports
    // `private` on every repository and `visibility` on newer payloads; a
    // repository counts as public only when it says so explicitly.
    isPublic:
      repository?.private === false &&
      (repository?.visibility === undefined ||
        repository?.visibility === "public"),
  };

  return {
    githubPrId,
    number,
    title,
    htmlUrl,
    authorGithubUserId,
    authorLogin,
    state: mapPullRequestState({
      state,
      merged_at: asIsoTimestamp(payload.merged_at),
    }),
    mergedAt: asIsoTimestamp(payload.merged_at),
    closedAt: asIsoTimestamp(payload.closed_at),
    mergeCommitSha: asNonEmptyString(payload.merge_commit_sha),
    repository: repositoryIdentity,
  };
}
