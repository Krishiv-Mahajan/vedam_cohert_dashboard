import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import { PERMITTED_STAFF_ROLES } from "@/features/identity/queries/get-user-authorization";
import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

/**
 * Validates whether an authenticated user is authorized to access the
 * Operational Approvals Desk (F38) on the server.
 *
 * Rules:
 * 1. User must be authenticated and authorized on the platform (`isAuthorized === true`).
 * 2. User must be a staff member (`isStaff === true`). Pure students and applicants are strictly denied.
 * 3. User must hold at least one active, unexpired permitted staff role grant.
 */
export function isAuthorizedForApprovals(
  auth: UserAuthorizationResult,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) {
    return false;
  }

  const activeRoles = auth.activeRoles || [];
  return activeRoles.some((r) => PERMITTED_STAFF_ROLES.includes(r.role));
}

/**
 * Checks whether an authorized staff member holds decision authority for a specific approval request.
 *
 * Enforces Feature Book F38 & Database Scope Invariants:
 * - Caller's role must match the request's designated approver_role.
 * - Global grant satisfies any cohort or cross-cohort request.
 * - Cohort-scoped grant satisfies only requests matching the grant's scope_id.
 * - Requester cannot decide their own request (separation of duties).
 */
export function canDecideApprovalRequest(
  auth: UserAuthorizationResult,
  request: {
    requested_by: string;
    approver_role: AppRole;
    cohort_id: string | null;
  },
  currentUserId: string,
): { canDecide: boolean; reason?: string } {
  if (!isAuthorizedForApprovals(auth)) {
    return {
      canDecide: false,
      reason: "Unauthorized: Staff authorization required.",
    };
  }

  // Separation of duties: requesters must recuse
  if (currentUserId === request.requested_by) {
    return {
      canDecide: false,
      reason:
        "Separation of duties: Requesters cannot decide their own requests.",
    };
  }

  const activeRoles = auth.activeRoles || [];
  const matchingGrants = activeRoles.filter(
    (r) => r.role === request.approver_role,
  );

  if (matchingGrants.length === 0) {
    return {
      canDecide: false,
      reason: `Missing required role: ${request.approver_role}`,
    };
  }

  // Scope check: global grant or matching cohort grant
  const hasScope = matchingGrants.some((g) => {
    if (g.scope_type === "global") return true;
    if (
      request.cohort_id &&
      (g.scope_type === "cohort" || g.scope_type === "cohort_track") &&
      g.scope_id === request.cohort_id
    ) {
      return true;
    }
    return false;
  });

  if (!hasScope) {
    return {
      canDecide: false,
      reason: "Grant scope does not cover the request's cohort.",
    };
  }

  return { canDecide: true };
}
