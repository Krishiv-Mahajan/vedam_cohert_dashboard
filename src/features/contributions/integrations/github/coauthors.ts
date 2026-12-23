import "server-only";

import { fetchGitHubJson } from "./client";
import type { GitHubPullRequestRef } from "../../types/pull-requests";

/**
 * Co-authors of a pull request.
 *
 * GitHub states co-authorship in the commits, not on the pull request: the
 * commits carry `Co-authored-by: Name <email>` trailers. The database stores
 * the immutable GitHub user id, never a login or an email, so a trailer only
 * becomes a co-author row when it resolves to an id. A trailer that cannot be
 * resolved is dropped rather than guessed at.
 */
const COMMITS_PER_PAGE = 250;
const MAX_USER_LOOKUPS = 10;

const COAUTHOR_TRAILER = /^\s*co-authored-by:\s*(.*?)\s*<([^<>]+)>\s*$/i;

/** `12345+login@users.noreply.github.com` or `login@users.noreply.github.com`. */
const NOREPLY_ADDRESS =
  /^(?:(\d+)\+)?([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))@users\.noreply\.github\.com$/i;

export interface CoauthorTrailer {
  name: string | null;
  email: string;
}

export interface CoauthorAddress {
  /** The id GitHub itself puts in the address, when the address carries one. */
  githubUserId: number | null;
  /** The login in the address, which can be resolved to an id. */
  login: string | null;
}

export function parseCoauthorTrailers(
  message: string | null | undefined,
): CoauthorTrailer[] {
  if (typeof message !== "string" || message.length === 0) {
    return [];
  }

  const trailers: CoauthorTrailer[] = [];

  for (const line of message.split(/\r?\n/)) {
    const match = COAUTHOR_TRAILER.exec(line);

    if (!match) {
      continue;
    }

    const email = match[2].trim();

    if (email.length === 0) {
      continue;
    }

    const name = match[1].trim();

    trailers.push({ name: name.length > 0 ? name : null, email });
  }

  return trailers;
}

export function readCoauthorAddress(email: string): CoauthorAddress {
  const match = NOREPLY_ADDRESS.exec(email.trim());

  if (!match) {
    return { githubUserId: null, login: null };
  }

  const id = match[1] ? Number.parseInt(match[1], 10) : null;

  return {
    githubUserId: Number.isSafeInteger(id) && (id ?? 0) > 0 ? id : null,
    login: match[2] ?? null,
  };
}

interface CommitPayload {
  commit?: { message?: unknown };
}

interface UserPayload {
  id?: unknown;
}

/**
 * The co-author ids a set of commit messages names, from the addresses that
 * carry an id. This is the part that needs no extra request; the logins that do
 * not carry one are resolved by the caller.
 */
export function coauthorIdsFromMessages(
  messages: Array<string | null | undefined>,
  authorGithubUserId: number,
): number[] {
  const ids = new Set<number>();

  for (const message of messages) {
    for (const trailer of parseCoauthorTrailers(message)) {
      const { githubUserId } = readCoauthorAddress(trailer.email);

      if (githubUserId !== null && githubUserId !== authorGithubUserId) {
        ids.add(githubUserId);
      }
    }
  }

  return Array.from(ids);
}

/**
 * Reads the pull request's commits and returns the co-author ids they name.
 *
 * The read is bounded: one page of commits, and at most ten user lookups for
 * the trailers that name a login without an id. Throws when any part of it
 * cannot be read, including a single user lookup, so the caller can tell "no
 * co-authors" from "we did not find out" and never mistake a partial answer
 * for the whole one.
 */
export async function resolveCoauthorIds(
  ref: GitHubPullRequestRef,
  authorGithubUserId: number,
  fetchJson: typeof fetchGitHubJson = fetchGitHubJson,
): Promise<number[]> {
  const commits = await fetchJson<CommitPayload[]>(
    `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/pulls/${ref.number}/commits?per_page=${COMMITS_PER_PAGE}`,
  );

  const messages: Array<string | null> = Array.isArray(commits)
    ? commits.map((commit) =>
        typeof commit?.commit?.message === "string"
          ? commit.commit.message
          : null,
      )
    : [];

  const ids = new Set<number>(
    coauthorIdsFromMessages(messages, authorGithubUserId),
  );

  const logins = new Set<string>();

  for (const message of messages) {
    for (const trailer of parseCoauthorTrailers(message)) {
      const address = readCoauthorAddress(trailer.email);

      if (address.githubUserId === null && address.login !== null) {
        logins.add(address.login);
      }
    }
  }

  let lookups = 0;

  for (const login of Array.from(logins)) {
    if (lookups >= MAX_USER_LOOKUPS) {
      break;
    }

    lookups += 1;

    // A lookup that fails makes the whole answer unknown rather than partial.
    // Returning the ids we happen to have would let the writer treat a short
    // list as the complete one and delete a co-author whose lookup failed, so
    // the error is left to the caller, which reports no answer at all and
    // leaves the stored rows untouched.
    const user = await fetchJson<UserPayload>(
      `/users/${encodeURIComponent(login)}`,
    );
    const id = typeof user?.id === "number" ? user.id : null;

    if (id !== null && id !== authorGithubUserId) {
      ids.add(id);
    }
  }

  return Array.from(ids);
}
