/**
 * The issue a pull request closes, read from the words of the pull request.
 *
 * A claim is credited against the issue it resolves, and a curated issue is
 * identified by its number in the same repository, so the number has to come
 * from what the pull request itself says. GitHub's convention is a closing
 * keyword in the body: Closes #12, Fixes #12, Resolves #12.
 *
 * A cross-repository reference (Closes other/repo#12) is deliberately not
 * accepted: that number belongs to a different repository and resolving it here
 * would attach the claim to the wrong issue.
 */
const CLOSING_KEYWORD =
  /(?:^|[\s,.;:!?()[\]{}"'>-])(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)\b/i;

export function parseLinkedIssueNumber(
  body: string | null | undefined,
): number | null {
  if (!body) {
    return null;
  }

  const match = CLOSING_KEYWORD.exec(body);

  if (!match) {
    return null;
  }

  const parsed = Number.parseInt(match[1] ?? "", 10);

  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}
