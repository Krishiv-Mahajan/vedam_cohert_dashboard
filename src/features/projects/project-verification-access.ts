import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

export const projectVerificationRoles = [
  "technical_lead",
  "verification_lead",
] as const;

/**
 * Matches the role and scope checks in public.get_project_review_queue()
 * (via private.project_panel_member / private.user_has_role).
 * Conflict-of-interest recusal and per-project actions remain enforced in Postgres.
 */
export function canAccessProjectVerification(
  auth: Pick<UserAuthorizationResult, "activeRoles" | "error">,
): boolean {
  if (auth.error) return false;
  return auth.activeRoles.some(
    ({ role, scope_type, scope_id }) =>
      projectVerificationRoles.some((candidate) => candidate === role) &&
      (scope_type === "global" ||
        ((scope_type === "cohort" ||
          scope_type === "repository" ||
          scope_type === "project") &&
          Boolean(scope_id))),
  );
}
