import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import { evaluatorRoles } from "./assessment-fields";

export type StaffAssessmentsAccess = "allow" | "review" | "deny";

/**
 * Matches the cohort/global lead scope required by F24 rubric authoring and
 * evaluator assignment RPCs (save_assessment_definition,
 * list_assessment_evaluators, assign_assessment_evaluator,
 * end_assessment_evaluator).
 */
export function getAssessmentRubricScope(
  auth: Pick<UserAuthorizationResult, "activeRoles" | "error">,
): { global: boolean; allowed: string[] } {
  if (auth.error) return { global: false, allowed: [] };
  const grants = auth.activeRoles.filter(
    ({ role }) => role === "curriculum_lead" || role === "governance",
  );
  return {
    global: grants.some(({ scope_type }) => scope_type === "global"),
    allowed: grants.flatMap(({ scope_type, scope_id }) =>
      scope_type === "cohort" && scope_id ? [scope_id] : [],
    ),
  };
}

/**
 * Matches the F24 evaluator role list enforced by private.evaluator_is_eligible.
 * Contribution-only roles (scorer, verification_lead, appeals_panel) remain
 * excluded; per-submission assignment and recusal remain enforced in Postgres.
 */
export function canAccessAssessmentReview(
  auth: Pick<UserAuthorizationResult, "activeRoles" | "error">,
): boolean {
  if (auth.error) return false;
  return auth.activeRoles.some(({ role }) =>
    evaluatorRoles.some((candidate) => candidate === role),
  );
}

/**
 * Resolves access for /work/assessments:
 * - "allow": curriculum_lead or governance with global or cohort scope
 * - "review": eligible F24 evaluator (e.g. mentor, track_lead, technical_lead)
 *   without rubric-authoring scope — redirect to /work/assessments/review
 * - "deny": auth error, student/alumni only, or non-F24 roles
 */
export function getStaffAssessmentsAccess(
  auth: Pick<UserAuthorizationResult, "activeRoles" | "error">,
): StaffAssessmentsAccess {
  if (auth.error) return "deny";
  const { global, allowed } = getAssessmentRubricScope(auth);
  if (global || allowed.length > 0) return "allow";
  if (canAccessAssessmentReview(auth)) return "review";
  return "deny";
}
