import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

/**
 * Checks whether the user holds global administrator authority (Platform Admin or Governance Officer).
 */
export function hasGlobalAdmin(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  return (auth.activeRoles || []).some(
    (r) =>
      (r.role === "platform_admin" || r.role === "governance") &&
      r.scope_type === "global",
  );
}

/**
 * Validates whether user is authorized to access Programme Health Reporting (F29).
 * Primary users per Feature Book: Programme Director (governance), Curriculum Lead, Track Lead (scoped).
 *
 * Rules:
 * - Global platform_admin and governance can access any cohort/track reporting.
 * - Cohort-scoped governance and curriculum_lead can access their assigned cohort.
 * - Track leads can access reporting for their assigned cohort and track.
 * - Regular learners and unauthorized staff are strictly denied (fail closed).
 */
export function canAccessProgrammeHealth(
  auth: UserAuthorizationResult,
  cohortId?: string,
  trackId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  if (hasGlobalAdmin(auth)) return true;

  return (auth.activeRoles || []).some((r) => {
    // 1. Global governance or curriculum_lead
    if (
      (r.role === "governance" || r.role === "curriculum_lead") &&
      r.scope_type === "global"
    ) {
      return true;
    }

    // 2. Cohort-scoped governance or curriculum_lead
    if (
      (r.role === "governance" || r.role === "curriculum_lead") &&
      r.scope_type === "cohort"
    ) {
      if (!cohortId) return true; // Can access the cohort picker/index
      return r.scope_id === cohortId;
    }

    // 3. Track lead: strictly restricted to their designated cohort AND track
    if (r.role === "track_lead") {
      if (!cohortId) return false; // Track leads require explicit cohort context
      // CRITICAL P0 INVARIANT: Track leads are NEVER permitted cohort-wide reporting!
      // trackId is strictly mandatory for any track lead reporting access.
      if (!trackId) return false;

      // When a specific track is requested, track lead must have a matching track or cohort_track grant
      if (r.scope_type === "track" && r.scope_id === trackId) return true;
      if (r.scope_type === "cohort_track") {
        if (
          r.scope_id === trackId ||
          r.scope_id === `${cohortId}:${trackId}` ||
          r.scope_id === cohortId
        ) {
          return true;
        }
      }
      if (r.scope_type === "global") return true;
      return false;
    }

    return false;
  });
}
