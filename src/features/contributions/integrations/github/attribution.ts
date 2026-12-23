/**
 * Whether a pull request can be recorded as this member's evidence.
 *
 * Recording evidence is the start of an award chain, so the member must have
 * proven a GitHub account and the pull request must be theirs. Without the first
 * check any member could record any merged pull request; without the second a
 * member could claim somebody else's work by pasting its URL.
 */
export type AttributionFailure = "no_linked_account" | "not_author";

export const ATTRIBUTION_MESSAGES: Record<AttributionFailure, string> = {
  no_linked_account:
    "Connect your GitHub account before recording a pull request. Until then we cannot tell which pull requests are yours.",
  not_author:
    "That pull request was opened by another GitHub account, so it cannot be recorded as your contribution.",
};

export function attributionFailure(options: {
  /** The member's linked, active GitHub user id, or null when they have none. */
  actorGithubUserId: number | null;
  /** The pull request author's immutable GitHub user id. */
  authorGithubUserId: number;
}): AttributionFailure | null {
  if (options.actorGithubUserId === null) {
    return "no_linked_account";
  }

  if (options.actorGithubUserId !== options.authorGithubUserId) {
    return "not_author";
  }

  return null;
}
