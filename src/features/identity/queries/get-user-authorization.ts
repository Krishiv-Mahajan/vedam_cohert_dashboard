import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Human staff roles explicitly authorized to access the platform.
 * Excludes machine/service roles like 'integration_worker'.
 */
export const PERMITTED_STAFF_ROLES: Database["public"]["Enums"]["app_role"][] =
  [
    "platform_admin",
    "governance",
    "curriculum_lead",
    "technical_lead",
    "track_lead",
    "mentor",
    "verification_lead",
    "scorer",
    "appeals_panel",
    "event_operations",
    "finance_lead",
    "rewards_custodian",
    "community_publisher",
  ];

export interface UserAuthorizationResult {
  isAuthorized: boolean;
  isStudent: boolean;
  isStaff: boolean;
  cohortMemberships: Array<{
    id: string;
    cohort_id: string;
    status: Database["public"]["Enums"]["membership_status"];
    academic_year: number;
  }>;
  activeRoles: Array<{
    id: string;
    role: Database["public"]["Enums"]["app_role"];
    scope_type: Database["public"]["Enums"]["grant_scope_type"];
    scope_id: string | null;
  }>;
  error?: string;
}

function logAuthDiagnostic(
  failedQuery: "cohort_memberships" | "role_grants",
  error: { code?: string },
) {
  // Do not emit account IDs, SQL, messages, details or hints from the database.
  const code = /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code ?? "")
    ? error.code
    : "unknown";
  console.error("[AUTH_DIAGNOSTIC]", { failedQuery, code });
}

/**
 * Evaluates whether an authenticated user is authorized to access the platform.
 * Queries cohort_memberships and role_grants under the caller's authenticated RLS context.
 * Safely handles multiple rows without assuming single-row results.
 */
export async function getUserAuthorization(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<UserAuthorizationResult> {
  // 1. Query cohort memberships for the user (active, paused, or graduated students)
  const { data: memberships, error: memberError } = await supabase
    .from("cohort_memberships")
    .select("id, cohort_id, status, academic_year")
    .eq("user_id", userId)
    .in("status", ["active", "paused", "graduated"]);

  if (memberError) {
    logAuthDiagnostic("cohort_memberships", memberError);
    return {
      isAuthorized: false,
      isStudent: false,
      isStaff: false,
      cohortMemberships: [],
      activeRoles: [],
      error: "Authorization could not be verified.",
    };
  }

  // 2. Query role grants for the user (active staff grants)
  const now = new Date().toISOString();
  const { data: roles, error: roleError } = await supabase
    .from("role_grants")
    .select("id, role, scope_type, scope_id, valid_from, valid_until, status")
    .eq("user_id", userId)
    .eq("status", "active")
    .lte("valid_from", now);

  if (roleError) {
    logAuthDiagnostic("role_grants", roleError);
    return {
      isAuthorized: false,
      isStudent: false,
      isStaff: false,
      cohortMemberships: [],
      activeRoles: [],
      error: "Authorization could not be verified.",
    };
  }

  // Filter for valid unexpired roles belonging to permitted human staff roles
  const activePermittedRoles = (roles || []).filter((r) => {
    const isUnexpired = !r.valid_until || r.valid_until > now;
    const isPermitted = PERMITTED_STAFF_ROLES.includes(r.role);
    return isUnexpired && isPermitted;
  });

  const isStudent = (memberships || []).length > 0;
  const isStaff = activePermittedRoles.length > 0;
  const isAuthorized = isStudent || isStaff;

  return {
    isAuthorized,
    isStudent,
    isStaff,
    cohortMemberships: memberships || [],
    activeRoles: activePermittedRoles,
  };
}
