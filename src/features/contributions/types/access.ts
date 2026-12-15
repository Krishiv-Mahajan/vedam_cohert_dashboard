import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

/**
 * The one place that decides who may open the contribution pages.
 *
 * Navigation and the pages themselves both call these, so a link that appears
 * and a page that loads can never disagree. The rules are the ones the council
 * settled:
 *
 *   My Contributions  actively enrolled students, and only their own claims
 *   Issue Bank        actively enrolled students, plus issue curators in scope
 *   Claiming          active enrolment, always, curators included
 *
 * Curator scope itself is not re-implemented here: the role grant carries the
 * track or repository it covers and the database enforces it on write.
 */
const CURATOR_ROLES: ReadonlyArray<
  UserAuthorizationResult["activeRoles"][number]["role"]
> = ["track_lead", "technical_lead"];

export function isActivelyEnrolled(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized) {
    return false;
  }

  return auth.cohortMemberships.some(
    (membership) => membership.status === "active",
  );
}

export function isIssueCurator(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized) {
    return false;
  }

  return auth.activeRoles.some((role) => CURATOR_ROLES.includes(role.role));
}

export function canAccessIssueBank(auth: UserAuthorizationResult): boolean {
  return isActivelyEnrolled(auth) || isIssueCurator(auth);
}

export function canAccessMyContributions(
  auth: UserAuthorizationResult,
): boolean {
  return isActivelyEnrolled(auth);
}

export function canClaimIssues(auth: UserAuthorizationResult): boolean {
  return isActivelyEnrolled(auth);
}
