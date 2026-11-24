import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "./get-user-authorization";
import type {
  AdmissionsApplicationItem,
  ApplicationStatus,
  ApplicationStatusEvent,
} from "../types/application";
import type { Database } from "@/types/database";

export interface GetAdmissionsApplicationsParams {
  cohortId?: string;
  status?: ApplicationStatus | "all";
  searchQuery?: string;
}

export interface GetAdmissionsApplicationsResult {
  applications: AdmissionsApplicationItem[];
  totalCount: number;
  error?: string;
}

/**
 * Validates whether the user holds admissions review capability (Governance or Curriculum Lead).
 * Scoped curriculum leads may only inspect applications for their designated cohort.
 */
export function canAccessAdmissionsReview(
  activeRoles: Array<{
    role: Database["public"]["Enums"]["app_role"];
    scope_type: Database["public"]["Enums"]["grant_scope_type"];
    scope_id: string | null;
  }>,
  cohortId?: string,
): { permitted: boolean; allowedCohortIds: string[] | "all" } {
  const isGlobalGovernance = activeRoles.some(
    (r) =>
      (r.role === "governance" || r.role === "platform_admin") &&
      r.scope_type === "global",
  );
  const isGlobalCurriculumLead = activeRoles.some(
    (r) => r.role === "curriculum_lead" && r.scope_type === "global",
  );

  if (isGlobalGovernance || isGlobalCurriculumLead) {
    return { permitted: true, allowedCohortIds: "all" };
  }

  // Scoped roles
  const scopedCohorts = activeRoles
    .filter(
      (r) =>
        (r.role === "governance" || r.role === "curriculum_lead") &&
        r.scope_type === "cohort" &&
        r.scope_id !== null,
    )
    .map((r) => r.scope_id as string);

  if (scopedCohorts.length === 0) {
    return { permitted: false, allowedCohortIds: [] };
  }

  if (cohortId) {
    const isPermitted = scopedCohorts.includes(cohortId);
    return {
      permitted: isPermitted,
      allowedCohortIds: isPermitted ? [cohortId] : [],
    };
  }

  return { permitted: true, allowedCohortIds: scopedCohorts };
}

/**
 * Fetches applications for admissions staff review (F03 / A02 Admissions Desk).
 *
 * Enforces PostgreSQL Row Level Security:
 * - "applications: admissions staff read scoped"
 * - "application events: admissions staff read scoped"
 *
 * Enriches each application with:
 * - Intake academic year eligibility flags based on cohort rules.
 * - Cross-cohort application duplicate and enrolled membership conflict indicators.
 * - Chronological decision and status event history.
 */
export async function getAdmissionsApplications(
  params: GetAdmissionsApplicationsParams = {},
): Promise<GetAdmissionsApplicationsResult> {
  try {
    const supabase = await createClient();

    // 1. Authenticate caller
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        applications: [],
        totalCount: 0,
        error: "Unauthenticated: Sign in required to access admissions desk.",
      };
    }

    // 2. Authorize caller via role grants
    const authResult = await getUserAuthorization(supabase, user.id);
    if (!authResult.isAuthorized || !authResult.isStaff) {
      return {
        applications: [],
        totalCount: 0,
        error: "Unauthorized: Staff permissions required.",
      };
    }

    const { permitted, allowedCohortIds } = canAccessAdmissionsReview(
      authResult.activeRoles,
      params.cohortId,
    );

    if (!permitted) {
      return {
        applications: [],
        totalCount: 0,
        error:
          "Unauthorized: You do not have permissions to review admissions for this cohort.",
      };
    }

    // 3. Build query for applications
    let query = supabase
      .from("applications")
      .select(
        `
        id,
        applicant_id,
        cohort_id,
        academic_year,
        institution_name,
        institutional_identity_id,
        programme_of_study,
        statement,
        consent_policy_version_id,
        consent_given_at,
        status,
        submitted_at,
        decided_by,
        decided_at,
        decision_reason,
        created_at,
        updated_at,
        applicant:applicant_id (
          id,
          full_name,
          display_name,
          avatar_url
        ),
        cohort:cohort_id (
          id,
          code,
          name,
          eligible_academic_years
        ),
        institutional_identity:institutional_identity_id (
          id,
          email,
          institution_name,
          status,
          verified_at
        ),
        decided_by_profile:decided_by (
          id,
          full_name,
          display_name
        )
      `,
      )
      .order("created_at", { ascending: false });

    // Apply cohort filter
    if (params.cohortId) {
      query = query.eq("cohort_id", params.cohortId);
    } else if (allowedCohortIds !== "all") {
      query = query.in("cohort_id", allowedCohortIds);
    }

    // Apply status filter
    if (params.status && params.status !== "all") {
      query = query.eq("status", params.status);
    }

    const { data: rawApps, error: appsError } = await query;

    if (appsError) {
      console.error("[GET_ADMISSIONS_APPLICATIONS_ERROR]", appsError.message);
      return {
        applications: [],
        totalCount: 0,
        error: "Failed to load admissions applications.",
      };
    }

    if (!rawApps || rawApps.length === 0) {
      return { applications: [], totalCount: 0 };
    }

    // 4. Gather unique applicant IDs and application IDs for conflict and history lookups
    const applicantIds = Array.from(
      new Set(rawApps.map((a) => a.applicant_id)),
    );
    const applicationIds = rawApps.map((a) => a.id);

    // Parallel fetch: cross-cohort applications, existing memberships, and status history events
    const [crossCohortRes, membershipsRes, eventsRes] = await Promise.all([
      // Lookup other applications from the same applicants
      supabase
        .from("applications")
        .select("id, applicant_id, cohort_id, status, cohorts:cohort_id(code)")
        .in("applicant_id", applicantIds),

      // Lookup if applicant is already an active member of any cohort
      supabase
        .from("cohort_memberships")
        .select("id, user_id, cohort_id, status, cohorts:cohort_id(code)")
        .in("user_id", applicantIds)
        .in("status", ["active", "paused", "graduated"]),

      // Lookup application decision history
      supabase
        .from("application_status_events")
        .select(
          "id, application_id, from_status, to_status, actor_id, reason, created_at",
        )
        .in("application_id", applicationIds)
        .order("created_at", { ascending: true }),
    ]);

    const crossCohortApps = crossCohortRes.data || [];
    const existingMemberships = membershipsRes.data || [];
    const statusEvents = (eventsRes.data || []) as ApplicationStatusEvent[];

    // Map history events by application ID
    const eventsByAppId = new Map<string, ApplicationStatusEvent[]>();
    for (const ev of statusEvents) {
      const list = eventsByAppId.get(ev.application_id) || [];
      list.push(ev);
      eventsByAppId.set(ev.application_id, list);
    }

    // 5. Transform and enrich application records
    const applications: AdmissionsApplicationItem[] = rawApps.map((raw) => {
      const applicant = Array.isArray(raw.applicant)
        ? raw.applicant[0]
        : raw.applicant;
      const cohort = Array.isArray(raw.cohort) ? raw.cohort[0] : raw.cohort;
      const instIdentity = Array.isArray(raw.institutional_identity)
        ? raw.institutional_identity[0]
        : raw.institutional_identity;
      const decidedByProfile = Array.isArray(raw.decided_by_profile)
        ? raw.decided_by_profile[0]
        : raw.decided_by_profile;

      const cohortEligibleYears: number[] =
        cohort?.eligible_academic_years || [];
      const isEligibleYear = cohortEligibleYears.includes(raw.academic_year);

      // Check cross-cohort duplicate applications
      const otherApps = crossCohortApps.filter(
        (ca) => ca.applicant_id === raw.applicant_id && ca.id !== raw.id,
      );
      const enrolledMemberships = existingMemberships.filter(
        (m) => m.user_id === raw.applicant_id,
      );

      const conflictReasons: string[] = [];
      if (otherApps.length > 0) {
        const codes = otherApps
          .map((a) => {
            const c = Array.isArray(a.cohorts) ? a.cohorts[0] : a.cohorts;
            return c?.code || a.cohort_id;
          })
          .join(", ");
        conflictReasons.push(`Also applied to: ${codes}`);
      }

      if (enrolledMemberships.length > 0) {
        const memberInfo = enrolledMemberships
          .map((m) => {
            const c = Array.isArray(m.cohorts) ? m.cohorts[0] : m.cohorts;
            return `${c?.code || m.cohort_id} (${m.status})`;
          })
          .join(", ");
        conflictReasons.push(`Enrolled member: ${memberInfo}`);
      }

      if (!isEligibleYear) {
        conflictReasons.push(
          `Year ${raw.academic_year} ineligible for ${cohort?.code || "cohort"} (permitted: ${cohortEligibleYears.join(", ")})`,
        );
      }

      const hasConflict = conflictReasons.length > 0;
      const conflictDetails = hasConflict ? conflictReasons.join(" · ") : null;

      return {
        id: raw.id,
        applicant_id: raw.applicant_id,
        applicant_name: applicant?.full_name || "Unknown Applicant",
        applicant_display_name: applicant?.display_name || null,
        applicant_avatar_url: applicant?.avatar_url || null,
        cohort_id: raw.cohort_id,
        cohort_code: cohort?.code || "COHORT",
        cohort_name: cohort?.name || "Cohort",
        cohort_eligible_years: cohortEligibleYears,
        academic_year: raw.academic_year,
        institution_name: raw.institution_name,
        institutional_identity_id: raw.institutional_identity_id,
        institutional_email: instIdentity?.email || null,
        institutional_verified: instIdentity?.status === "verified",
        programme_of_study: raw.programme_of_study,
        statement: raw.statement,
        consent_policy_version_id: raw.consent_policy_version_id,
        consent_given_at: raw.consent_given_at,
        status: raw.status,
        submitted_at: raw.submitted_at,
        decided_by: raw.decided_by,
        decided_by_name: decidedByProfile?.full_name || null,
        decided_at: raw.decided_at,
        decision_reason: raw.decision_reason,
        created_at: raw.created_at,
        updated_at: raw.updated_at,
        is_academic_year_eligible: isEligibleYear,
        has_conflict_or_duplicate: hasConflict,
        conflict_details: conflictDetails,
        decision_history: eventsByAppId.get(raw.id) || [],
      };
    });

    // 6. Optional search query filter (applicant name, display name, institution, programme of study)
    let filtered = applications;
    if (params.searchQuery && params.searchQuery.trim().length > 0) {
      const q = params.searchQuery.toLowerCase().trim();
      filtered = applications.filter(
        (app) =>
          app.applicant_name.toLowerCase().includes(q) ||
          (app.applicant_display_name &&
            app.applicant_display_name.toLowerCase().includes(q)) ||
          (app.institution_name &&
            app.institution_name.toLowerCase().includes(q)) ||
          (app.programme_of_study &&
            app.programme_of_study.toLowerCase().includes(q)),
      );
    }

    return {
      applications: filtered,
      totalCount: filtered.length,
    };
  } catch (err) {
    console.error("[GET_ADMISSIONS_APPLICATIONS_UNEXPECTED]", err);
    return {
      applications: [],
      totalCount: 0,
      error: "An unexpected error occurred while loading admissions.",
    };
  }
}
