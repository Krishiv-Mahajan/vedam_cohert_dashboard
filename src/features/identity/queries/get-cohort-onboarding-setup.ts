import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "./get-user-authorization";
import { canAccessDiagnosticsReview } from "./get-cohort-diagnostics";
import type {
  OnboardingStepCompletionRecord,
  OnboardingStepRecord,
  StudentSetupProgressSummary,
} from "../types/onboarding";
import type { Database } from "@/types/database";

export interface CohortOnboardingSetupData {
  steps: OnboardingStepRecord[];
  studentProgress: StudentSetupProgressSummary[];
  canManageSteps: boolean;
  canManageGlobalSteps: boolean;
  error?: string;
}

function hasStepManagementRole(
  activeRoles: Array<{
    role: Database["public"]["Enums"]["app_role"];
    scope_type: Database["public"]["Enums"]["grant_scope_type"];
    scope_id: string | null;
  }>,
  cohortId: string,
): { canManageCohort: boolean; canManageGlobal: boolean } {
  const allowed = new Set<Database["public"]["Enums"]["app_role"]>([
    "platform_admin",
    "governance",
    "curriculum_lead",
  ]);

  const canManageGlobal = activeRoles.some(
    (r) => allowed.has(r.role) && r.scope_type === "global",
  );
  const canManageCohort =
    canManageGlobal ||
    activeRoles.some(
      (r) =>
        allowed.has(r.role) &&
        r.scope_type === "cohort" &&
        r.scope_id === cohortId,
    );

  return { canManageCohort, canManageGlobal };
}

/**
 * Fetches configurable onboarding steps (global + cohort-specific) and
 * per-student setup completion progress for staff desks.
 */
export async function getCohortOnboardingSetup(
  cohortId: string,
): Promise<CohortOnboardingSetupData> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        steps: [],
        studentProgress: [],
        canManageSteps: false,
        canManageGlobalSteps: false,
        error: "Unauthenticated",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!authResult.isAuthorized || !authResult.isStaff) {
      return {
        steps: [],
        studentProgress: [],
        canManageSteps: false,
        canManageGlobalSteps: false,
        error: "Unauthorized: Staff permissions required.",
      };
    }

    const { canManageCohort, canManageGlobal } = hasStepManagementRole(
      authResult.activeRoles,
      cohortId,
    );
    const diagnosticsAccess = canAccessDiagnosticsReview(
      authResult.activeRoles,
      cohortId,
    );

    if (!canManageCohort && !diagnosticsAccess.permitted) {
      return {
        steps: [],
        studentProgress: [],
        canManageSteps: false,
        canManageGlobalSteps: false,
        error:
          "Unauthorized: Insufficient permissions to view cohort onboarding progress.",
      };
    }

    const [
      { data: stepRows, error: stepsError },
      { data: memberRows, error: membersError },
    ] = await Promise.all([
      supabase
        .from("onboarding_steps")
        .select(
          "id, cohort_id, slug, category, title, description, command_snippet, required, sort_order, is_active, created_by, created_at, updated_at",
        )
        .or(`cohort_id.is.null,cohort_id.eq.${cohortId}`)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("cohort_memberships")
        .select("id, user_id, status, profiles:user_id (display_name)")
        .eq("cohort_id", cohortId)
        .in("status", ["active", "paused", "graduated"])
        .order("created_at", { ascending: true }),
    ]);

    if (stepsError) {
      console.error("[GET_COHORT_ONBOARDING_STEPS_ERROR]", stepsError.message);
    }
    if (membersError) {
      console.error(
        "[GET_COHORT_ONBOARDING_MEMBERS_ERROR]",
        membersError.message,
      );
    }

    const steps = (stepRows || []) as OnboardingStepRecord[];
    const activeSteps = steps.filter((s) => s.is_active);
    const activeStepIds = new Set(activeSteps.map((s) => s.id));
    const requiredStepIds = new Set(
      activeSteps.filter((s) => s.required).map((s) => s.id),
    );

    const members = memberRows || [];
    const membershipIds = members.map((m) => m.id);

    let completions: OnboardingStepCompletionRecord[] = [];
    if (membershipIds.length > 0) {
      const { data: completionRows, error: completionsError } = await supabase
        .from("onboarding_step_completions")
        .select("id, membership_id, step_id, completed_at, completed_by")
        .in("membership_id", membershipIds);

      if (completionsError) {
        console.error(
          "[GET_COHORT_ONBOARDING_COMPLETIONS_ERROR]",
          completionsError.message,
        );
      } else {
        completions = (completionRows ||
          []) as OnboardingStepCompletionRecord[];
      }
    }

    const completionsByMembership = new Map<
      string,
      OnboardingStepCompletionRecord[]
    >();
    for (const c of completions) {
      if (!activeStepIds.has(c.step_id)) continue;
      const list = completionsByMembership.get(c.membership_id) ?? [];
      list.push(c);
      completionsByMembership.set(c.membership_id, list);
    }

    const studentProgress: StudentSetupProgressSummary[] = members.map((m) => {
      const profileRaw = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      const displayName =
        (profileRaw as { display_name?: string } | null)?.display_name ||
        "Cohort Member";
      const memberCompletions = completionsByMembership.get(m.id) ?? [];
      const completedStepIds = memberCompletions.map((c) => c.step_id);
      const completedRequiredCount = completedStepIds.filter((id) =>
        requiredStepIds.has(id),
      ).length;

      let lastCompletedAt: string | null = null;
      for (const c of memberCompletions) {
        if (!lastCompletedAt || c.completed_at > lastCompletedAt) {
          lastCompletedAt = c.completed_at;
        }
      }

      return {
        membershipId: m.id,
        userId: m.user_id,
        displayName,
        membershipStatus: m.status,
        totalActiveSteps: activeSteps.length,
        completedCount: completedStepIds.length,
        requiredCount: requiredStepIds.size,
        completedRequiredCount,
        completedStepIds,
        lastCompletedAt,
      };
    });

    return {
      steps,
      studentProgress,
      canManageSteps: canManageCohort,
      canManageGlobalSteps: canManageGlobal,
    };
  } catch (err) {
    console.error("[GET_COHORT_ONBOARDING_SETUP_UNEXPECTED]", err);
    return {
      steps: [],
      studentProgress: [],
      canManageSteps: false,
      canManageGlobalSteps: false,
      error: "Failed to load cohort onboarding setup data.",
    };
  }
}
