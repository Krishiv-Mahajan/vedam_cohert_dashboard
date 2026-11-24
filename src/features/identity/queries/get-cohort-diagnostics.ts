import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "./get-user-authorization";
import type { Database } from "@/types/database";
import type {
  CohortDiagnosticsFilter,
  CohortDiagnosticsQueryResult,
  CohortDiagnosticsSummary,
  StaffDiagnosticItem,
  DiagnosticStatus,
  ReadinessPathway,
} from "../types/onboarding";

/**
 * Validates whether the user holds diagnostic review capability (Governance or Curriculum Lead).
 * Scoped curriculum leads may only inspect and assess diagnostics for their designated cohort.
 */
export function canAccessDiagnosticsReview(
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
 * Fetches diagnostic attempts for staff review and assessment (F04 Onboarding Diagnostic Desk).
 *
 * Enforces PostgreSQL Row Level Security:
 * - "diagnostics: supervisors read and assess"
 * - "memberships: programme staff read scoped"
 * - "pathways: supervisors read"
 */
export async function getCohortDiagnostics(
  params: CohortDiagnosticsFilter,
): Promise<CohortDiagnosticsQueryResult & { error?: string }> {
  try {
    const supabase = await createClient();

    // 1. Authenticate caller
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        diagnostics: [],
        summary: emptySummary(),
        cohort: null,
        error:
          "Unauthenticated: Sign in required to access diagnostics review.",
      };
    }

    // 2. Authorize caller via role grants
    const authResult = await getUserAuthorization(supabase, user.id);
    if (!authResult.isAuthorized || !authResult.isStaff) {
      return {
        diagnostics: [],
        summary: emptySummary(),
        cohort: null,
        error: "Unauthorized: Staff permissions required.",
      };
    }

    const { permitted, allowedCohortIds } = canAccessDiagnosticsReview(
      authResult.activeRoles,
      params.cohortId,
    );

    if (!permitted) {
      return {
        diagnostics: [],
        summary: emptySummary(),
        cohort: null,
        error:
          "Unauthorized: You do not have permissions to review diagnostics for this cohort.",
      };
    }

    // 3. Build diagnostic query joined with membership and profiles
    let query = supabase.from("diagnostic_attempts").select(
      `
        id,
        membership_id,
        attempt_number,
        status,
        git_evidence,
        code_evidence,
        debugging_evidence,
        submitted_at,
        recommended_pathway,
        feedback,
        reattempt_plan,
        assessed_by,
        assessed_at,
        created_at,
        updated_at,
        cohort_memberships!inner (
          id,
          cohort_id,
          user_id,
          status,
          joined_at,
          profiles (
            id,
            display_name,
            primary_email,
            avatar_url,
            github_username
          )
        )
      `,
    );

    if (params.cohortId) {
      query = query.eq("cohort_memberships.cohort_id", params.cohortId);
    } else if (allowedCohortIds !== "all") {
      query = query.in("cohort_memberships.cohort_id", allowedCohortIds);
    }

    if (params.status === "pending") {
      query = query.eq("status", "submitted");
    } else if (params.status && params.status !== "all") {
      query = query.eq("status", params.status);
    }

    // Order: submitted items first (pending assessment), then by newest submission
    query = query
      .order("submitted_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });

    const { data: rows, error: queryError } = await query;

    if (queryError) {
      console.error("[GET_COHORT_DIAGNOSTICS_ERROR]", queryError.message);
      return {
        diagnostics: [],
        summary: emptySummary(),
        cohort: null,
        error: "Failed to fetch diagnostic attempts.",
      };
    }

    if (!rows || rows.length === 0) {
      // Fetch cohort metadata if cohortId was specified
      const cohortMeta = params.cohortId
        ? await fetchCohortMeta(supabase, params.cohortId)
        : null;

      return {
        diagnostics: [],
        summary: emptySummary(),
        cohort: cohortMeta,
      };
    }

    // 4. Fetch active pathway assignments for these memberships
    const membershipIds = Array.from(new Set(rows.map((r) => r.membership_id)));

    const { data: pathwayRows } = await supabase
      .from("pathway_assignments")
      .select("id, membership_id, pathway, reason, started_at")
      .in("membership_id", membershipIds)
      .is("ended_at", null);

    const activePathwayMap = new Map<
      string,
      {
        id: string;
        pathway: ReadinessPathway;
        reason: string;
        started_at: string;
      }
    >();

    if (pathwayRows) {
      for (const p of pathwayRows) {
        activePathwayMap.set(p.membership_id, {
          id: p.id,
          pathway: p.pathway,
          reason: p.reason,
          started_at: p.started_at,
        });
      }
    }

    // 5. Map and filter results
    const searchQuery = params.searchQuery?.trim().toLowerCase();

    type DiagnosticRow = (typeof rows)[number];

    const diagnostics: StaffDiagnosticItem[] = [];

    for (const row of rows as DiagnosticRow[]) {
      const membershipData = Array.isArray(row.cohort_memberships)
        ? row.cohort_memberships[0]
        : row.cohort_memberships;

      if (!membershipData) continue;

      const profileData = Array.isArray(membershipData.profiles)
        ? membershipData.profiles[0]
        : membershipData.profiles;

      const profile = profileData
        ? {
            id: profileData.id,
            display_name: profileData.display_name,
            primary_email: profileData.primary_email,
            avatar_url: profileData.avatar_url,
            github_username: profileData.github_username,
          }
        : null;

      // Filter by search query if provided
      if (searchQuery) {
        const matchesName =
          profile?.display_name?.toLowerCase().includes(searchQuery) ?? false;
        const matchesEmail =
          profile?.primary_email.toLowerCase().includes(searchQuery) ?? false;
        const matchesGithub =
          profile?.github_username?.toLowerCase().includes(searchQuery) ??
          false;

        if (!matchesName && !matchesEmail && !matchesGithub) {
          continue;
        }
      }

      diagnostics.push({
        id: row.id,
        membership_id: row.membership_id,
        attempt_number: row.attempt_number,
        status: row.status as DiagnosticStatus,
        git_evidence: row.git_evidence,
        code_evidence: row.code_evidence,
        debugging_evidence: row.debugging_evidence,
        submitted_at: row.submitted_at,
        recommended_pathway: row.recommended_pathway as ReadinessPathway | null,
        feedback: row.feedback,
        reattempt_plan: row.reattempt_plan,
        assessed_by: row.assessed_by,
        assessed_at: row.assessed_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
        member: {
          id: membershipData.id,
          cohort_id: membershipData.cohort_id,
          user_id: membershipData.user_id,
          status: membershipData.status,
          joined_at: membershipData.joined_at,
          profile,
        },
        current_pathway: activePathwayMap.get(row.membership_id) || null,
      });
    }

    // 6. Calculate summary metrics
    const summary: CohortDiagnosticsSummary = {
      total: diagnostics.length,
      pending: diagnostics.filter((d) => d.status === "submitted").length,
      assessed: diagnostics.filter((d) => d.status === "assessed").length,
      draft: diagnostics.filter((d) => d.status === "draft").length,
      foundationCount: diagnostics.filter(
        (d) =>
          d.recommended_pathway === "foundation" ||
          d.current_pathway?.pathway === "foundation",
      ).length,
      acceleratedCount: diagnostics.filter(
        (d) =>
          d.recommended_pathway === "accelerated" ||
          d.current_pathway?.pathway === "accelerated",
      ).length,
    };

    // 7. Cohort metadata
    const cohortMeta = params.cohortId
      ? await fetchCohortMeta(supabase, params.cohortId)
      : null;

    return {
      diagnostics,
      summary,
      cohort: cohortMeta,
    };
  } catch (error) {
    console.error("[GET_COHORT_DIAGNOSTICS_UNEXPECTED_ERROR]", error);
    return {
      diagnostics: [],
      summary: emptySummary(),
      cohort: null,
      error: "An unexpected error occurred while loading diagnostics.",
    };
  }
}

function emptySummary(): CohortDiagnosticsSummary {
  return {
    total: 0,
    pending: 0,
    assessed: 0,
    draft: 0,
    foundationCount: 0,
    acceleratedCount: 0,
  };
}

async function fetchCohortMeta(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cohortId: string,
): Promise<{ id: string; name: string } | null> {
  const { data } = await supabase
    .from("cohorts")
    .select("id, name")
    .eq("id", cohortId)
    .single();

  return data ?? null;
}
