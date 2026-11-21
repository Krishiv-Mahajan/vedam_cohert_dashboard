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
 * Validates whether user is authorized to access Cohort Administration (/settings/cohorts).
 * If cohortId is provided, also verifies scope for scoped roles like curriculum_lead.
 */
export function canAccessCohortAdmin(
  auth: UserAuthorizationResult,
  cohortId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  if (hasGlobalAdmin(auth)) return true;

  return (auth.activeRoles || []).some((r) => {
    if (r.role !== "curriculum_lead") return false;
    if (r.scope_type === "global") return true;
    if (r.scope_type === "cohort" && cohortId) {
      return r.scope_id === cohortId;
    }
    // General access to /settings/cohorts index for cohort-scoped curriculum lead
    if (r.scope_type === "cohort" && !cohortId) return true;
    return false;
  });
}

/**
 * Validates whether user is authorized to access Role & Access Management (/settings/roles).
 * Strictly requires platform_admin or governance with global scope.
 */
export function canAccessRolesAdmin(auth: UserAuthorizationResult): boolean {
  return hasGlobalAdmin(auth);
}

/**
 * Validates whether user is authorized to access Policy Management (/settings/policies).
 * Strictly requires platform_admin or governance.
 */
export function canAccessPoliciesAdmin(auth: UserAuthorizationResult): boolean {
  return hasGlobalAdmin(auth);
}

/**
 * Validates whether user is authorized to access Data Imports (/settings/imports).
 * Requires platform_admin, governance, or curriculum_lead (global or matching cohort).
 */
export function canAccessImportsAdmin(
  auth: UserAuthorizationResult,
  cohortId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  if (hasGlobalAdmin(auth)) return true;

  return (auth.activeRoles || []).some((r) => {
    if (r.role !== "curriculum_lead") return false;
    if (r.scope_type === "global") return true;
    if (r.scope_type === "cohort" && cohortId) {
      return r.scope_id === cohortId;
    }
    if (r.scope_type === "cohort" && !cohortId) return true;
    return false;
  });
}

/**
 * Validates whether user is authorized to access Audit Trail (/settings/audit).
 * Strictly requires platform_admin or governance with global scope.
 */
export function canAccessAuditAdmin(auth: UserAuthorizationResult): boolean {
  return hasGlobalAdmin(auth);
}

/**
 * Validates whether user is authorized to perform privileged rewards administration (benefits proposal, confirmation, publication).
 * Requires platform_admin, governance, rewards_custodian, or finance_lead.
 */
export function canAccessRewardsAdmin(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  if (hasGlobalAdmin(auth)) return true;
  return (auth.activeRoles || []).some(
    (r) => r.role === "rewards_custodian" || r.role === "finance_lead",
  );
}

/**
 * Validates whether user is authorized to access System Configuration (/settings/system).
 * Strictly requires platform_admin or governance with global scope.
 */
export function canAccessSystemAdmin(auth: UserAuthorizationResult): boolean {
  return hasGlobalAdmin(auth);
}

/**
 * Validates whether user is authorized to access Cohort Onboarding (/onboarding).
 * Requires active or paused student cohort membership. Pure staff/admin users are denied.
 */
export function canAccessOnboarding(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized) return false;
  const memberships = auth.cohortMemberships || [];
  return memberships.some(
    (m) => m.status === "active" || m.status === "paused",
  );
}

/**
 * Validates whether user is authorized to access Alumni Portal (/alumni).
 * Requires graduated or active cohort membership. Pure staff without student membership are denied.
 */
export function canAccessAlumni(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized) return false;
  const memberships = auth.cohortMemberships || [];
  return memberships.length > 0;
}

/**
 * Validates whether user is authorized to reserve catalog rewards (member operation).
 * Database RPC reserve_reward strictly restricts reservations to members with active or graduated cohort memberships.
 */
export function canReserveRewards(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized) return false;
  const memberships = auth.cohortMemberships || [];
  return memberships.some(
    (m) => m.status === "active" || m.status === "graduated",
  );
}

/**
 * Validates whether user is authorized to access Rewards (/rewards).
 * Requires active/graduated student status or rewards management staff role.
 */
export function canAccessRewards(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized) return false;
  const memberships = auth.cohortMemberships || [];
  const hasStudentRewards = memberships.some(
    (m) =>
      m.status === "active" ||
      m.status === "paused" ||
      m.status === "graduated",
  );
  if (hasStudentRewards) return true;

  const activeRoles = auth.activeRoles || [];
  return activeRoles.some(
    (r) =>
      [
        "rewards_custodian",
        "finance_lead",
        "governance",
        "platform_admin",
      ].includes(r.role) &&
      (r.scope_type === "global" || r.scope_type === "cohort"),
  );
}

/**
 * Returns secondary navigation capabilities for AdminSubNav based on user authorization.
 */
export function getAdminSubNavCapabilities(auth: UserAuthorizationResult): {
  canRoles: boolean;
  canCohorts: boolean;
  canPolicies: boolean;
  canImports: boolean;
  canAudit: boolean;
  canSystem: boolean;
} {
  return {
    canRoles: canAccessRolesAdmin(auth),
    canCohorts: canAccessCohortAdmin(auth),
    canPolicies: canAccessPoliciesAdmin(auth),
    canImports: canAccessImportsAdmin(auth),
    canAudit: canAccessAuditAdmin(auth),
    canSystem: canAccessSystemAdmin(auth),
  };
}
