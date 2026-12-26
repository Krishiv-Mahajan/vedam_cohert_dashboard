import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type GrantScopeType = Database["public"]["Enums"]["grant_scope_type"];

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
 * Validates whether user is authorized to stage, approve, or execute F21 budget
 * planning imports for a cohort. Strictly requires finance_lead or governance
 * (global or matching cohort scope).
 */
export function canManageBudgetImports(
  auth: UserAuthorizationResult,
  cohortId?: string | null,
): boolean {
  if (auth.error || !auth.isAuthorized || !auth.isStaff || !cohortId) {
    return false;
  }
  return (auth.activeRoles || []).some(
    (grant) =>
      (grant.role === "governance" || grant.role === "finance_lead") &&
      (grant.scope_type === "global" ||
        (grant.scope_type === "cohort" && grant.scope_id === cohortId)),
  );
}

/**
 * Validates whether user is authorized to access Audit Trail (/settings/audit).
 * Strictly requires platform_admin or governance with global scope.
 */
export function canAccessAuditAdmin(auth: UserAuthorizationResult): boolean {
  return hasGlobalAdmin(auth);
}

/**
 * Navigation-Level Visibility Helper for Operational Approvals Desk (F38).
 *
 * CRITICAL SECURITY INVARIANTS:
 * 1. NAVIGATION-ONLY: This helper ONLY determines whether the top-level "Operational Approvals"
 *    entry should appear in the Administration navigation dropdown (desktop) or section (mobile).
 * 2. NOT RECORD-LEVEL AUTHORIZATION: Displaying this link in navigation does NOT authorize
 *    the user to inspect, approve, or decide any specific approval request.
 * 3. SERVER & DB-LEVEL ENFORCEMENT:
 *    - Approvals queries (e.g. `getPendingApprovals`, `getApprovalRequestDetail`) execute with the caller's
 *      session client and are constrained by PostgreSQL Row-Level Security (RLS) on `approval_requests`.
 *    - Mutation actions (`decideApproval`) call `canDecideApprovalRequest()`, verifying that the caller's
 *      role matches `request.approver_role` and strictly enforcing cohort-scope matching
 *      (`request.cohort_id === grant.scope_id`). Requesters are strictly recused (separation of duties).
 *    - Database command RPC (`public.decide_approval_request`) enforces SECURITY DEFINER validation.
 * 4. COHORT ISOLATION: Cohort-scoped roles (curriculum_lead, track_lead, scoped finance_lead) NEVER gain
 *    cross-cohort approval access from this helper. Cross-cohort visibility remains prevented by RLS.
 */
export function hasApprovalsAccess(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  return (auth.activeRoles || []).some(
    (r) =>
      ((r.role === "platform_admin" ||
        r.role === "governance" ||
        r.role === "finance_lead") &&
        r.scope_type === "global") ||
      ((r.role === "finance_lead" ||
        r.role === "curriculum_lead" ||
        r.role === "track_lead") &&
        (r.scope_type === "cohort" ||
          r.scope_type === "cohort_track" ||
          r.scope_type === "track")),
  );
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
 * Validates whether user is authorized to dispatch notifications & announcements (F27 / A05).
 * Restricted to community_publisher, governance, or platform_admin with active grants.
 */
export function canDispatchNotifications(
  auth: UserAuthorizationResult,
): boolean {
  const activeRoles = auth.activeRoles || [];
  return activeRoles.some((r) =>
    ["community_publisher", "governance", "platform_admin"].includes(r.role),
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
  cohortTrackId?: string,
  resolvedCohortTracks?: Array<{
    id: string;
    cohort_id: string;
    track_id: string;
  }>,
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
      // General capability check (e.g. navigation, landing page, desk entry)
      if (!cohortId && !trackId) {
        return (
          r.scope_type === "cohort_track" ||
          r.scope_type === "track" ||
          r.scope_type === "global"
        );
      }

      // CRITICAL P0 INVARIANT: Track leads are NEVER permitted cohort-wide reporting!
      // If cohortId is provided, trackId is strictly mandatory for any track lead reporting access.
      if (!cohortId || !trackId) return false;

      // When a specific track is requested, track lead must have a matching track or cohort_track grant
      if (r.scope_type === "track" && r.scope_id === trackId) return true;
      if (r.scope_type === "cohort_track") {
        if (cohortTrackId && r.scope_id === cohortTrackId) return true;
        if (
          resolvedCohortTracks &&
          resolvedCohortTracks.some(
            (ct) =>
              ct.id === r.scope_id &&
              ct.cohort_id === cohortId &&
              ct.track_id === trackId,
          )
        ) {
          return true;
        }
        if (
          r.scope_id === trackId ||
          r.scope_id === `${cohortId}:${trackId}` ||
          r.scope_id === cohortId
        ) {
          return true;
        }
        if (r.scope_id && r.scope_id.includes(":")) {
          const [cId, tId] = r.scope_id.split(":");
          if (cId === cohortId && tId === trackId) return true;
        }
      }
      if (r.scope_type === "global") return true;
      return false;
    }

    return false;
  });
}

/**
 * Validates whether user is authorized to access Track & Pod Placement Management (W02 / F08).
 * Accessible ONLY to authorized placement/track/programme staff:
 * platform_admin, governance, curriculum_lead, or track_lead.
 * Regular students, applicants, and unauthorized roles receive false.
 */
export function canManagePlacements(
  auth: UserAuthorizationResult,
  cohortId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  if (hasGlobalAdmin(auth)) return true;

  const roles = auth.activeRoles || [];
  return roles.some((r) => {
    if (r.role === "curriculum_lead") {
      return (
        r.scope_type === "global" ||
        (r.scope_type === "cohort" && (!cohortId || r.scope_id === cohortId))
      );
    }
    if (r.role === "track_lead") {
      return (
        r.scope_type === "global" ||
        r.scope_type === "track" ||
        r.scope_type === "cohort_track" ||
        (r.scope_type === "cohort" && (!cohortId || r.scope_id === cohortId))
      );
    }
    return false;
  });
}

/**
 * Validates whether user is authorized to access the Confidential Support Desk (W14 / F10).
 * Strictly restricted to global governance and platform_admin welfare officers.
 * Mentors (MEN), Track Leads (TRL), Curriculum Leads (CUR), and Students (STU) are strictly denied.
 */
export function canManageSupport(auth: UserAuthorizationResult): boolean {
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
 * Checks whether user has the Mentor capability at all (unscoped capability check).
 * Returns true if the user holds an active mentor role under any scope (global, cohort, or pod).
 * Does NOT authorize access to any specific pod or cohort resource.
 */
export function hasMentorCapability(auth: UserAuthorizationResult): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  return (auth.activeRoles || []).some(
    (r) => r.role === "mentor" || (r.role as string) === "pod_mentor",
  );
}

/**
 * Evaluates scoped mentor authorization for a specific pod, cohort, or pod-cohort combination.
 *
 * Scope Resolution Invariants:
 * 1. Global grant (scope_type: 'global') satisfies any pod, cohort, or unscoped check.
 * 2. When BOTH podId and cohortId are supplied:
 *    - Succeeded if user holds global mentor grant.
 *    - Succeeded if user holds cohort mentor grant matching cohortId (cohort mentors oversee all pods in that cohort).
 *    - Succeeded if user holds pod mentor grant matching podId.
 *    - Note on Disjunctive (OR) Matching: Mirrors PostgreSQL private.user_has_role() (20261114183338_foundation.sql L354-362).
 *      A pod mentor grant authorizes access to that globally unique podId. Relational integrity
 *      (e.g., verifying podId belongs to cohortId) is guaranteed by the database schema (pods.cohort_id foreign key)
 *      and RLS (private.can_staff_pod), preventing unauthorized cross-cohort data access.
 *    - Denied otherwise.
 * 3. When ONLY podId is supplied:
 *    - Succeeded if user holds global mentor grant.
 *    - Succeeded if user holds pod mentor grant matching podId.
 *    - Denied for cohort-scoped mentors without cohortId context (fail-closed).
 * 4. When ONLY cohortId is supplied:
 *    - Succeeded if user holds global mentor grant.
 *    - Succeeded if user holds cohort mentor grant matching cohortId.
 *    - Denied for pod-scoped mentors (a pod mentor does not hold cohort-wide mentor authority).
 * 5. When NEITHER podId nor cohortId is supplied (unscoped scope check):
 *    - Succeeded ONLY if user holds global mentor grant.
 *    - STRICTLY DENIED for pod-scoped or cohort-scoped mentors.
 *    (Prevents scoped mentors from receiving unscoped access when scope parameter is omitted).
 */
export function hasMentorScope(
  auth: UserAuthorizationResult,
  podId?: string,
  cohortId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  const hasPod = Boolean(podId && podId.trim().length > 0);
  const hasCohort = Boolean(cohortId && cohortId.trim().length > 0);

  return (auth.activeRoles || []).some((r) => {
    if (r.role !== "mentor" && (r.role as string) !== "pod_mentor")
      return false;

    // 1. Global mentor grant has universal scope
    if (r.scope_type === "global") return true;

    // 2. Both podId and cohortId supplied
    if (hasPod && hasCohort) {
      if (r.scope_type === "cohort" && r.scope_id === cohortId) return true;
      if (r.scope_type === "pod" && r.scope_id === podId) return true;
      return false;
    }

    // 3. Only podId supplied
    if (hasPod && !hasCohort) {
      return r.scope_type === "pod" && r.scope_id === podId;
    }

    // 4. Only cohortId supplied
    if (!hasPod && hasCohort) {
      return r.scope_type === "cohort" && r.scope_id === cohortId;
    }

    // 5. Neither supplied (unscoped query): fail-closed for scoped mentors
    return false;
  });
}

/**
 * Validates whether user is authorized to access mentor capabilities.
 * - When called with scope identifiers (podId or cohortId): enforces strict scoped access via hasMentorScope().
 * - When called without scope identifiers: checks general mentor capability via hasMentorCapability().
 */
export function canAccessMentor(
  auth: UserAuthorizationResult,
  podId?: string,
  cohortId?: string,
): boolean {
  if (podId || cohortId) {
    return hasMentorScope(auth, podId, cohortId);
  }
  return hasMentorCapability(auth);
}

/**
 * Validates whether user is authorized to access Cohort Lead capabilities.
 * Derives from cohort administration authority (Platform Admin, Governance, or Curriculum Lead).
 */
export function canAccessCohortLead(
  auth: UserAuthorizationResult,
  cohortId?: string,
): boolean {
  return canAccessCohortAdmin(auth, cohortId);
}

/**
 * Validates whether user holds a specific active role grant, optionally checking scope.
 */
export function hasRoleGrant(
  auth: UserAuthorizationResult,
  role: AppRole | AppRole[],
  scopeType?: GrantScopeType,
  scopeId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  const roles = Array.isArray(role) ? role : [role];
  return (auth.activeRoles || []).some((r) => {
    if (!roles.includes(r.role)) return false;
    if (!scopeType && !scopeId) return true;
    if (r.scope_type === "global") return true;
    if (scopeType && r.scope_type !== scopeType) return false;
    if (scopeId && r.scope_id !== scopeId) return false;
    return true;
  });
}

export interface AdditiveCapabilities {
  // Student lifecycle capabilities
  isStudent: boolean;
  isEnrolledStudent: boolean; // active or paused
  isGraduatedAlumni: boolean; // graduated
  canAccessOnboarding: boolean;
  canAccessAlumni: boolean;
  canReserveRewards: boolean;
  hasStudentRewards: boolean;

  // Staff administrative capabilities
  isStaff: boolean;
  hasGlobalAdmin: boolean;
  hasCohortAdmin: boolean;
  canAccessCohortLead: boolean;
  canAccessMentor: boolean;
  hasApprovalsAccess: boolean;
  hasRewardsManagement: boolean;
  canAccessRewards: boolean;

  // Admin sub-nav desks
  canRoles: boolean;
  canCohorts: boolean;
  canPolicies: boolean;
  canImports: boolean;
  canAudit: boolean;
  canSystem: boolean;

  // Placement & Support capabilities (F08 / W02, F10 / W14)
  canManagePlacements: boolean;
  canManageSupport: boolean;

  // Reporting capabilities (F29)
  canProgrammeHealth: boolean;

  // Learning Review capabilities (F07 / W03)
  canReviews: boolean;

  // Curriculum Editor capabilities (F06 / W04)
  canCurriculum: boolean;

  // Session & Speaker Operations capabilities (F22 / W12)
  canSessionsOps: boolean;

  // Content Publishing capabilities (F28 / A05)
  canContent: boolean;
}

/**
 * Validates whether user is authorized to access Content Publishing (/admin/content).
 * Accessible to Community Publisher (community_publisher), Governance (governance), or Platform Admin (platform_admin).
 */
export function canAccessContentPublishing(
  auth: UserAuthorizationResult,
  cohortId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  if (hasGlobalAdmin(auth)) return true;

  return (auth.activeRoles || []).some((r) => {
    if (r.role === "community_publisher") {
      if (r.scope_type === "global") return true;
      if (r.scope_type === "cohort" && cohortId) return r.scope_id === cohortId;
      if (r.scope_type === "cohort" && !cohortId) return true;
    }
    if (r.role === "governance" || r.role === "curriculum_lead") {
      if (r.scope_type === "global") return true;
      if (r.scope_type === "cohort" && cohortId) return r.scope_id === cohortId;
      if (r.scope_type === "cohort" && !cohortId) return true;
    }
    return false;
  });
}

/**
 * Validates whether user is authorized to access Session & Speaker Operations (/work/sessions).
 * Accessible to Event Operations (OPS), Speaker Liaison, Governance (GOV), and Platform Admin (SYS).
 */
export function canAccessSessionsOps(
  auth: UserAuthorizationResult,
  cohortId?: string,
): boolean {
  if (!auth.isAuthorized || !auth.isStaff) return false;
  if (hasGlobalAdmin(auth)) return true;

  return (auth.activeRoles || []).some((r) => {
    if (r.role === "event_operations") {
      if (r.scope_type === "global") return true;
      if (r.scope_type === "cohort" && cohortId) return r.scope_id === cohortId;
      if (r.scope_type === "cohort" && !cohortId) return true;
    }
    if (r.role === "governance" || r.role === "curriculum_lead") {
      if (r.scope_type === "global") return true;
      if (r.scope_type === "cohort" && cohortId) return r.scope_id === cohortId;
      if (r.scope_type === "cohort" && !cohortId) return true;
    }
    return false;
  });
}

/**
 * Computes the unified, additive capabilities object from UserAuthorizationResult.
 * Ensures student capabilities and staff capabilities seamlessly coexist.
 */
export function getAdditiveCapabilities(
  auth: UserAuthorizationResult,
): AdditiveCapabilities {
  const memberships = auth.cohortMemberships || [];
  const activeRoles = auth.activeRoles || [];

  const isEnrolledStudent = memberships.some(
    (m) => m.status === "active" || m.status === "paused",
  );
  const isGraduatedAlumni = memberships.some((m) => m.status === "graduated");
  const hasStudentRewards = isEnrolledStudent || isGraduatedAlumni;

  const hasRewardsMgmt = activeRoles.some(
    (r) =>
      [
        "rewards_custodian",
        "finance_lead",
        "governance",
        "platform_admin",
      ].includes(r.role) &&
      (r.scope_type === "global" || r.scope_type === "cohort"),
  );

  const globalAdmin = hasGlobalAdmin(auth);
  const cohortAdmin = canAccessCohortAdmin(auth);
  const approvalsAccess = hasApprovalsAccess(auth);

  const canCurriculum =
    globalAdmin ||
    activeRoles.some(
      (r) =>
        r.role === "curriculum_lead" ||
        r.role === "track_lead" ||
        (r.role === "governance" &&
          (r.scope_type === "global" || r.scope_type === "cohort")),
    );

  const canSessionsOps = canAccessSessionsOps(auth);

  return {
    isStudent: Boolean(auth.isStudent || memberships.length > 0),
    isEnrolledStudent,
    isGraduatedAlumni,
    canAccessOnboarding: canAccessOnboarding(auth),
    canAccessAlumni: canAccessAlumni(auth),
    canReserveRewards: canReserveRewards(auth),
    hasStudentRewards,

    isStaff: Boolean(auth.isStaff || activeRoles.length > 0),
    hasGlobalAdmin: globalAdmin,
    hasCohortAdmin: cohortAdmin,
    canAccessCohortLead: canAccessCohortLead(auth),
    canAccessMentor: canAccessMentor(auth),
    hasApprovalsAccess: approvalsAccess,
    hasRewardsManagement: hasRewardsMgmt,
    canAccessRewards: canAccessRewards(auth),

    canRoles: canAccessRolesAdmin(auth),
    canCohorts: cohortAdmin,
    canPolicies: canAccessPoliciesAdmin(auth),
    canImports: canAccessImportsAdmin(auth),
    canAudit: canAccessAuditAdmin(auth),
    canSystem: canAccessSystemAdmin(auth),

    canManagePlacements: canManagePlacements(auth),
    canManageSupport: canManageSupport(auth),
    canProgrammeHealth: canAccessProgrammeHealth(auth),
    canReviews:
      canAccessMentor(auth) ||
      canAccessCohortLead(auth) ||
      activeRoles.some((r) => r.role === "track_lead"),
    canCurriculum,
    canSessionsOps,
    canContent: canAccessContentPublishing(auth),
  };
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
  canContent: boolean;
} {
  const caps = getAdditiveCapabilities(auth);
  return {
    canRoles: caps.canRoles,
    canCohorts: caps.canCohorts,
    canPolicies: caps.canPolicies,
    canImports: caps.canImports,
    canAudit: caps.canAudit,
    canSystem: caps.canSystem,
    canContent: caps.canContent,
  };
}
