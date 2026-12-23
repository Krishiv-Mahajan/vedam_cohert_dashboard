/**
 * Turns what an importer pasted into repository names.
 *
 * A paste is usually a column out of a sheet or a handful of links, so both
 * forms are accepted and normalised to `owner/repo`. Anything else is reported
 * back rather than guessed at, because a repository name that is almost right
 * imports the wrong repository.
 */

export const MAX_REPOSITORIES_PER_IMPORT = 200;

const NAME_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export interface ParsedRepositoryList {
  names: string[];
  rejected: string[];
  truncated: boolean;
}

export function parseRepositoryList(input: string): ParsedRepositoryList {
  const seen = new Set<string>();
  const names: string[] = [];
  const rejected: string[] = [];
  let truncated = false;

  const candidates = input
    .split(/[\n,]+/)
    .map((candidate) => candidate.trim())
    .filter((candidate) => candidate.length > 0);

  for (const candidate of candidates) {
    const name = normaliseRepositoryName(candidate);

    if (!name) {
      rejected.push(candidate);
      continue;
    }

    const key = name.toLowerCase();

    if (seen.has(key)) {
      continue;
    }

    if (names.length >= MAX_REPOSITORIES_PER_IMPORT) {
      truncated = true;
      break;
    }

    seen.add(key);
    names.push(name);
  }

  return { names, rejected, truncated };
}

/** Accepts `owner/repo` or a github.com URL and returns `owner/repo`. */
export function normaliseRepositoryName(value: string): string | null {
  let candidate = value.trim();

  if (candidate.length === 0) {
    return null;
  }

  const urlMatch = candidate.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/?#]+)/i,
  );

  if (urlMatch) {
    candidate = `${urlMatch[1]}/${urlMatch[2]}`;
  }

  candidate = candidate.replace(/\/+$/, "").replace(/\.git$/i, "");

  if (!NAME_PATTERN.test(candidate)) {
    return null;
  }

  const [owner, repo] = candidate.split("/");

  if (owner.length === 0 || repo.length === 0) {
    return null;
  }

  return candidate;
}
