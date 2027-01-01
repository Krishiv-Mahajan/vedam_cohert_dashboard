import { evaluatorRoles } from "@/features/projects/assessments/assessment-fields";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import {
  canAccessProgrammeHealth,
  canDispatchNotifications,
  getAdditiveCapabilities,
  type AdditiveCapabilities,
} from "@/features/administration/utils/admin-authorization";
import {
  canAccessIssueBank,
  canAccessMyContributions,
} from "@/features/contributions/types/access";

export interface NavItem {
  href: string;
  label: string;
  description?: string;
  badge?: string;
}

export interface NavigationModel {
  primaryItems: NavItem[];
  adminWorkspaceItems: NavItem[];
  learnerWorkspaceItems: NavItem[];
  roleBadge: {
    label: string;
    isStaff: boolean;
    isStudent: boolean;
  };
  capabilities: AdditiveCapabilities;
}

export type ClientNavigationModel = NavigationModel;

/**
 * Returns serializable NavigationModel across the Server Component -> Client Component boundary.
 */
export function toClientNavigation(nav: NavigationModel): NavigationModel {
  return nav;
}
export interface MobileNavigationStructure {
  baselineLinks: NavItem[];
  hasAdministrationSection: boolean;
  administrationLinks: NavItem[];
  userRoleBadge: string;
}

// Deterministic role display priority for multi-role staff
const STAFF_ROLE_PRIORITY: Record<string, number> = {
  platform_admin: 1,
  governance: 2,
  finance_lead: 3,
  curriculum_lead: 4,
  track_lead: 5,
  technical_lead: 6,
  verification_lead: 7,
  appeals_panel: 8,
  rewards_custodian: 9,
  event_operations: 10,
  community_publisher: 11,
  scorer: 12,
  mentor: 13,
  integration_worker: 14,
};

const STAFF_ROLE_DISPLAY: Record<string, string> = {
  platform_admin: "Platform Admin",
  governance: "Governance",
  finance_lead: "Finance Lead",
  curriculum_lead: "Cohort Lead",
  track_lead: "Track Lead",
  technical_lead: "Technical Lead",
  verification_lead: "Verification Lead",
  appeals_panel: "Appeals Panel",
  rewards_custodian: "Rewards Custodian",
  event_operations: "Event Ops",
  community_publisher: "Community Publisher",
  scorer: "Scorer",
  mentor: "Mentor",
  integration_worker: "Integration Worker",
};

function formatFallbackRole(role: string): string {
  const words = role.replace(/_/g, " ").split(" ");
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Resolves the structured sections rendered inside the Mobile Navigation Drawer (DashboardHeader).
 *
 * Verifies the mobile UI contract:
 * 1. baselineLinks: Top section containing student baseline links (Overview, Onboarding, Issue Bank, My Contributions, Rewards, Alumni, Settings).
 * 2. hasAdministrationSection: Boolean flag controlling the presence of the Administration header and divider.
 * 3. administrationLinks: Grouped administrative desk links (Approvals, Cohorts, System, Policies, Imports, Roles, Audit).
 */
export function resolveMobileNavigationStructure(
  nav: NavigationModel,
): MobileNavigationStructure {
  return {
    baselineLinks: nav.primaryItems,
    hasAdministrationSection: nav.adminWorkspaceItems.length > 0,
    administrationLinks: nav.adminWorkspaceItems,
    userRoleBadge: nav.roleBadge.label,
  };
}

/**
 * Pure projection function that transforms UserAuthorizationResult
 * into a structured NavigationModel for DashboardHeader and mobile navigation.
 *
 * Additive Multi-Role Invariants:
 * 1. One identity, one student profile, multiple additive roles.
 * 2. Student baseline navigation is never removed or displaced by staff roles.
 * 3. Administrative desks are grouped distinctly so they don't clutter the primary navbar.
 * 4. Zero duplicate queries: Projects exclusively from pre-computed authResult.
 * 5. Scope-aware: Checks role + scope combinations for administrative privileges.
 * 6. Learner lifecycle-aware: Enrolled (active/paused) vs graduated students.
 */
export function resolveNavigation(
  auth: UserAuthorizationResult,
): NavigationModel {
  const caps = getAdditiveCapabilities(auth);
  const activeRoles = auth.activeRoles || [];

  // 1. Primary Navigation Construction (Student Baseline First)
  // For enrolled students, Overview directs to the Student Home workspace (/app).
  // Pure staff or unenrolled users direct to /welcome.
  const overviewHref = caps.isEnrolledStudent ? "/app" : "/welcome";
  const primaryItems: NavItem[] = [{ href: overviewHref, label: "Dashboard" }];

  if (caps.isEnrolledStudent) {
    primaryItems.push({ href: "/app/roadmap", label: "Roadmap" });
    primaryItems.push({ href: "/app/missions", label: "Missions" });
    primaryItems.push({ href: "/app/sessions", label: "Sessions" });
    primaryItems.push({
      href: "/onboarding",
      label: "Onboarding & Diagnostics",
    });
    primaryItems.push({ href: "/app/pod", label: "My Pod" });
  }

  if (caps.isEnrolledStudent || caps.isGraduatedAlumni) {
    primaryItems.push({ href: "/app/projects", label: "Projects" });
    primaryItems.push({ href: "/app/assessments", label: "Assessments" });
    primaryItems.push({ href: "/app/recognition", label: "Recognition" });
  }

  if (
    activeRoles.some(
      ({ role }) => role === "technical_lead" || role === "verification_lead",
    )
  ) {
    primaryItems.push({
      href: "/work/projects",
      label: "Project verification",
    });
  }

  if (
    activeRoles.some(({ role }) =>
      evaluatorRoles.some((candidate) => candidate === role),
    )
  ) {
    primaryItems.push({
      href: "/work/assessments/review",
      label: "Assigned assessments",
    });
  }

  if (
    activeRoles.some(
      ({ role, scope_type }) =>
        (role === "curriculum_lead" || role === "governance") &&
        (scope_type === "cohort" || scope_type === "global"),
    )
  ) {
    primaryItems.push({
      href: "/work/assessments",
      label: "Assessment rubrics",
    });
  }

  // The navigation offers exactly what the pages allow: the issue bank to
  // actively enrolled students and issue curators, my contributions to actively
  // enrolled students only. Both call the same gate functions the pages call.
  if (canAccessIssueBank(auth)) {
    primaryItems.push({ href: "/app/issues", label: "Issue Bank" });
  }

  if (canAccessMyContributions(auth)) {
    primaryItems.push({
      href: "/app/contributions",
      label: "My Contributions",
    });
  }

  if (caps.canAccessRewards) {
    primaryItems.push({ href: "/rewards", label: "Rewards" });
  }

  if (caps.isGraduatedAlumni) {
    primaryItems.push({ href: "/alumni", label: "Alumni" });
  }

  if (caps.isEnrolledStudent) {
    primaryItems.push({ href: "/support", label: "Support" });
  }

  if (auth.isAuthorized) {
    primaryItems.push({
      href: "/notifications",
      label: "Notifications",
    });
  }

  primaryItems.push({
    href: "/settings/profile",
    label: "My Settings",
  });

  // 2. Grouped Administration Desks
  const adminWorkspaceItems: NavItem[] = [];

  if (canDispatchNotifications(auth)) {
    adminWorkspaceItems.push({
      href: "/admin/notifications",
      label: "Announcements",
      description:
        "Compose and dispatch in-app notifications to cohort, track, pod, or staff audiences",
    });
  }

  if (caps.hasApprovalsAccess) {
    adminWorkspaceItems.push({
      href: "/approvals",
      label: "Operational Approvals",
      description: "Review pending budgets, commitments, and policy exceptions",
    });
  }

  if (caps.canCohorts) {
    adminWorkspaceItems.push({
      href: "/settings/cohorts",
      label: "Cohorts & Tracks",
      description:
        "Manage cohort schedules, calendar pauses, and track capacity",
    });
    adminWorkspaceItems.push({
      href: "/settings/onboarding",
      label: "Onboarding Steps",
      description:
        "Configure developer setup checklist steps and monitor student progress",
    });
  }

  if (caps.canManagePlacements) {
    adminWorkspaceItems.push({
      href: "/work/placements",
      label: "Placements",
      description:
        "Manage track placements, pod formation, and mentor assignments",
    });
  }

  if (caps.canAccessMentor || caps.canManagePlacements) {
    adminWorkspaceItems.push({
      href: "/work/pod-blockers",
      label: "Pod Blockers",
      description:
        "Triage, resolve, and escalate learner blockers in supervised pods",
    });
  }

  if (caps.canManageSupport) {
    adminWorkspaceItems.push({
      href: "/work/support",
      label: "Support Desk",
      description:
        "Review confidential support cases and grant deadline accommodations",
    });
  }

  if (canAccessProgrammeHealth(auth)) {
    adminWorkspaceItems.push({
      href: "/reporting",
      label: "Programme Health",
      description:
        "Cohort learning progress, review queue aging, mentor capacity, and blocker health",
    });
  }

  if (caps.hasGlobalAdmin) {
    adminWorkspaceItems.push({
      href: "/settings/roles",
      label: "Admin Desks",
      description: "Roles, governance policies, data imports, and system audit",
    });
  }

  if (caps.canReviews) {
    adminWorkspaceItems.push({
      href: "/work/reviews",
      label: "Mentor Reviews",
      description:
        "Review learning mission submissions from your assigned pods",
    });
  }

  const canVerifyContributions = activeRoles.some(
    (r) => r.role === "verification_lead" || r.role === "governance",
  );
  if (canVerifyContributions) {
    adminWorkspaceItems.push({
      href: "/work/contributions",
      label: "Contribution Queue",
      description:
        "Verify merged pull request claims, assign scorers, and approve awards",
    });
  }

  if (activeRoles.some((r) => r.role === "appeals_panel")) {
    adminWorkspaceItems.push({
      href: "/work/appeals",
      label: "Appeal Panel",
      description:
        "Review and decide contribution appeals assigned to you as a panelist",
    });
  }

  const canGovernRepositories = activeRoles.some(
    (r) =>
      r.role === "platform_admin" ||
      r.role === "governance" ||
      r.role === "technical_lead" ||
      r.role === "verification_lead" ||
      r.role === "track_lead",
  );
  if (canGovernRepositories) {
    adminWorkspaceItems.push({
      href: "/work/repositories",
      label: "Repository Governance",
      description:
        "Manage repository eligibility classifications and curate Issue Bank items",
    });
  }

  if (caps.canCurriculum) {
    adminWorkspaceItems.push({
      href: "/work/curriculum",
      label: "Curriculum Editor",
      description:
        "Manage 180-day missions, track syllabus, and workload budgets",
    });
  }

  if (caps.canSessionsOps) {
    adminWorkspaceItems.push({
      href: "/work/sessions",
      label: "Session Ops",
      description:
        "Speaker liaison, session delivery logistics, and backup practicals",
    });
  }

  if (caps.canContent) {
    adminWorkspaceItems.push({
      href: "/admin/content",
      label: "Content Publishing",
      description:
        "Draft, preview, publish, and withdraw public announcements and cohort resources",
    });
  }

  // 3. Additive Role Badge Label Resolution
  const isPlatformAdmin = activeRoles.some(
    (r) => r.role === "platform_admin" && r.scope_type === "global",
  );
  const isGovernance = activeRoles.some(
    (r) => r.role === "governance" && r.scope_type === "global",
  );
  const hasMentor = activeRoles.some(
    (r) => r.role === "mentor" || (r.role as string) === "pod_mentor",
  );
  const hasCurriculumLead = activeRoles.some(
    (r) => r.role === "curriculum_lead",
  );

  let roleLabel = "Student";

  if (caps.isStudent) {
    const baseLabel = caps.isGraduatedAlumni ? "Graduate" : "Student";
    const staffParts: string[] = [];

    if (isPlatformAdmin) {
      staffParts.push("Admin");
    } else if (isGovernance) {
      staffParts.push("Governance");
    }

    if (hasCurriculumLead) {
      staffParts.push("Cohort Lead");
    }

    if (hasMentor) {
      staffParts.push("Mentor");
    }

    // Additional staff roles sorted deterministically by priority
    const coveredRoles = new Set<string>();
    if (isPlatformAdmin) coveredRoles.add("platform_admin");
    if (isGovernance) coveredRoles.add("governance");
    if (hasCurriculumLead) coveredRoles.add("curriculum_lead");
    if (hasMentor) {
      coveredRoles.add("mentor");
      coveredRoles.add("pod_mentor");
    }

    const remainingRoles = Array.from(new Set(activeRoles.map((r) => r.role)))
      .filter((r) => !coveredRoles.has(r))
      .sort(
        (a, b) =>
          (STAFF_ROLE_PRIORITY[a] ?? 99) - (STAFF_ROLE_PRIORITY[b] ?? 99),
      );

    for (const r of remainingRoles) {
      staffParts.push(STAFF_ROLE_DISPLAY[r] || formatFallbackRole(r));
    }

    if (staffParts.length > 0) {
      roleLabel = `${baseLabel} + ${staffParts.join(" + ")}`;
    } else {
      roleLabel = caps.isGraduatedAlumni ? "Graduate · Alumni" : "Student";
    }
  } else if (caps.isStaff) {
    // Pure staff without student membership — Deterministic Multi-Role Ordering
    const uniqueStaffRoles = Array.from(
      new Set(activeRoles.map((r) => r.role)),
    ).sort(
      (a, b) => (STAFF_ROLE_PRIORITY[a] ?? 99) - (STAFF_ROLE_PRIORITY[b] ?? 99),
    );

    if (uniqueStaffRoles.length === 0) {
      roleLabel = "Staff";
    } else if (uniqueStaffRoles.length === 1) {
      const display =
        STAFF_ROLE_DISPLAY[uniqueStaffRoles[0]] ||
        formatFallbackRole(uniqueStaffRoles[0]);
      roleLabel = `Staff · ${display}`;
    } else if (uniqueStaffRoles.length === 2) {
      const role1 =
        STAFF_ROLE_DISPLAY[uniqueStaffRoles[0]] ||
        formatFallbackRole(uniqueStaffRoles[0]);
      const role2 =
        STAFF_ROLE_DISPLAY[uniqueStaffRoles[1]] ||
        formatFallbackRole(uniqueStaffRoles[1]);
      roleLabel = `Staff · ${role1} + ${role2}`;
    } else {
      const role1 =
        STAFF_ROLE_DISPLAY[uniqueStaffRoles[0]] ||
        formatFallbackRole(uniqueStaffRoles[0]);
      const role2 =
        STAFF_ROLE_DISPLAY[uniqueStaffRoles[1]] ||
        formatFallbackRole(uniqueStaffRoles[1]);
      roleLabel = `Staff · ${role1} + ${role2} (+${uniqueStaffRoles.length - 2})`;
    }
  }

  return {
    primaryItems,
    adminWorkspaceItems,
    learnerWorkspaceItems: [], // Backwards compatibility for external references
    roleBadge: {
      label: roleLabel,
      isStaff: caps.isStaff,
      isStudent: caps.isStudent,
    },
    capabilities: caps,
  };
}
