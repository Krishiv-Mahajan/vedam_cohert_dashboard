import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type GrantScopeType = Database["public"]["Enums"]["grant_scope_type"];
export type MembershipStatus = Database["public"]["Enums"]["membership_status"];

export interface NavItem {
  href: string;
  label: string;
  description?: string;
  badge?: string;
}

export interface NavigationModel {
  primaryItems: NavItem[];
  learnerWorkspaceItems: NavItem[];
  roleBadge: {
    label: string;
    isStaff: boolean;
  };
  capabilities: {
    hasGlobalAdmin: boolean;
    hasCohortAdmin: boolean;
    hasApprovalsAccess: boolean;
    hasRewardsManagement: boolean;
    hasStudentRewards: boolean;
    canAccessRewards: boolean;
    isEnrolledStudent: boolean;
    isGraduatedAlumni: boolean;
  };
}

/**
 * Pure projection function that transforms the existing UserAuthorizationResult
 * into a structured NavigationModel for DashboardHeader and mobile navigation.
 *
 * Invariants:
 * 1. Zero duplicate queries: Projects exclusively from the pre-computed authResult.
 * 2. Scope-aware: Checks role + scope combinations permitted by actual route guards.
 * 3. Learner lifecycle-aware: Distinguishes active/paused vs graduated students.
 * 4. Additive multi-role: Staff users with student memberships retain instant access to both.
 */
export function resolveNavigation(
  auth: UserAuthorizationResult,
): NavigationModel {
  const activeRoles = auth.activeRoles || [];
  const memberships = auth.cohortMemberships || [];

  // 1. Scope-Aware Administrative Capabilities
  const hasGlobalAdmin = activeRoles.some(
    (r) =>
      (r.role === "platform_admin" || r.role === "governance") &&
      r.scope_type === "global",
  );

  const hasCohortAdmin = activeRoles.some(
    (r) =>
      ((r.role === "platform_admin" || r.role === "governance") &&
        r.scope_type === "global") ||
      (r.role === "curriculum_lead" &&
        (r.scope_type === "global" || r.scope_type === "cohort")),
  );

  const hasApprovalsAccess = activeRoles.some(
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

  const hasRewardsManagement = activeRoles.some(
    (r) =>
      [
        "rewards_custodian",
        "finance_lead",
        "governance",
        "platform_admin",
      ].includes(r.role) &&
      (r.scope_type === "global" || r.scope_type === "cohort"),
  );

  // 2. Verified Learner Lifecycle Capabilities
  // Enrolled active/paused students who can complete onboarding & practicals
  const isEnrolledStudent = memberships.some(
    (m) => m.status === "active" || m.status === "paused",
  );

  // Graduated alumni with permanent credentials & portfolio
  const isGraduatedAlumni = memberships.some((m) => m.status === "graduated");

  // Rewards eligibility matches /rewards route authorization:
  // Active or graduated students with wallets, or staff with management rights
  const hasStudentRewards = isEnrolledStudent || isGraduatedAlumni;
  const canAccessRewards = hasStudentRewards || hasRewardsManagement;

  const isStaff = auth.isStaff || activeRoles.length > 0;

  // 3. Primary Navigation Construction
  const primaryItems: NavItem[] = [{ href: "/welcome", label: "Overview" }];

  if (isStaff) {
    // Administrative Navigation Flow
    if (hasCohortAdmin) {
      primaryItems.push({ href: "/settings/cohorts", label: "Cohorts" });
    }

    if (hasApprovalsAccess) {
      primaryItems.push({ href: "/approvals", label: "Approvals" });
    }

    if (hasGlobalAdmin) {
      primaryItems.push({ href: "/settings/roles", label: "Admin Desks" });
    } else {
      primaryItems.push({ href: "/settings/profile", label: "My Settings" });
    }

    if (canAccessRewards) {
      primaryItems.push({ href: "/rewards", label: "Rewards" });
    }
  } else {
    // Pure Learner / Student Navigation Flow
    if (isEnrolledStudent) {
      primaryItems.push({ href: "/onboarding", label: "Onboarding" });
    }

    if (canAccessRewards) {
      primaryItems.push({ href: "/rewards", label: "Rewards" });
    }

    if (isGraduatedAlumni) {
      primaryItems.push({ href: "/alumni", label: "Alumni" });
    }

    primaryItems.push({ href: "/settings/profile", label: "My Settings" });
  }

  // 4. Multi-Role Additive Learner Workspace Items
  // When a staff or admin user ALSO holds an enrolled or graduated student membership
  const learnerWorkspaceItems: NavItem[] = [];
  if (isStaff) {
    if (isEnrolledStudent) {
      learnerWorkspaceItems.push({
        href: "/onboarding",
        label: "Onboarding & Diagnostic",
        description: "Days 0–14 workstation and practical setup",
      });
    }

    if (isGraduatedAlumni) {
      learnerWorkspaceItems.push({
        href: "/alumni",
        label: "Alumni Credential & Portfolio",
        description: "Lifetime graduation status and showcase",
      });
    }

    if (
      hasStudentRewards &&
      !primaryItems.some((item) => item.href === "/rewards")
    ) {
      learnerWorkspaceItems.push({
        href: "/rewards",
        label: "Student Rewards Wallet",
        description: "View VC balance and active holds",
      });
    }
  }

  // 5. Role Badge Label
  let roleLabel = "Student";
  if (hasGlobalAdmin) {
    const isPlatformAdmin = activeRoles.some(
      (r) => r.role === "platform_admin" && r.scope_type === "global",
    );
    roleLabel = isPlatformAdmin
      ? "Staff · Platform Admin"
      : "Staff · Governance";
  } else if (isStaff) {
    const primaryRole = activeRoles[0]?.role || "operations";
    roleLabel = `Staff · ${primaryRole.replace(/_/g, " ").toUpperCase()}`;
  } else if (isGraduatedAlumni) {
    roleLabel = "Graduate · Alumni";
  } else if (isEnrolledStudent) {
    roleLabel = "Student";
  }

  return {
    primaryItems,
    learnerWorkspaceItems,
    roleBadge: {
      label: roleLabel,
      isStaff,
    },
    capabilities: {
      hasGlobalAdmin,
      hasCohortAdmin,
      hasApprovalsAccess,
      hasRewardsManagement,
      hasStudentRewards,
      canAccessRewards,
      isEnrolledStudent,
      isGraduatedAlumni,
    },
  };
}
