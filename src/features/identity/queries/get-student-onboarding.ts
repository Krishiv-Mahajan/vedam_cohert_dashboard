import { createClient } from "@/lib/supabase/server";
import type {
  DiagnosticAttempt,
  OnboardingStepCompletionRecord,
  OnboardingStepRecord,
  PathwayAssignment,
} from "../types/onboarding";

export interface StudentOnboardingData {
  membership: {
    id: string;
    cohort_id: string;
    cohort_name: string;
    cohort_code: string;
    academic_year: number;
    status: string;
  } | null;
  diagnosticAttempts: DiagnosticAttempt[];
  currentAttempt: DiagnosticAttempt | null;
  activePathway: PathwayAssignment | null;
  onboardingSteps: OnboardingStepRecord[];
  stepCompletions: OnboardingStepCompletionRecord[];
  error?: string;
}

/**
 * Fetches the caller's cohort membership, diagnostic practical attempts, and active readiness pathway.
 * Enforces RLS:
 * - "cohort_memberships: users read own"
 * - "diagnostics: members manage own drafts"
 * - "pathways: members read own"
 */
export async function getStudentOnboarding(
  userId?: string,
): Promise<StudentOnboardingData> {
  try {
    const supabase = await createClient();

    let targetUserId = userId;
    if (!targetUserId) {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return {
          membership: null,
          diagnosticAttempts: [],
          currentAttempt: null,
          activePathway: null,
          onboardingSteps: [],
          stepCompletions: [],
          error: "Unauthenticated",
        };
      }
      targetUserId = user.id;
    }

    // 1. Fetch active cohort membership with cohort details
    const { data: memberRows, error: memberError } = await supabase
      .from("cohort_memberships")
      .select("id, cohort_id, academic_year, status, cohorts(name, code)")
      .eq("user_id", targetUserId)
      .in("status", ["active", "paused", "graduated"])
      .order("created_at", { ascending: false })
      .limit(1);

    if (memberError) {
      console.error("[GET_ONBOARDING_MEMBERSHIP_ERROR]", memberError.message);
      return {
        membership: null,
        diagnosticAttempts: [],
        currentAttempt: null,
        activePathway: null,
        onboardingSteps: [],
        stepCompletions: [],
        error: "Failed to load cohort membership.",
      };
    }

    if (!memberRows || memberRows.length === 0) {
      const { data: globalSteps } = await supabase
        .from("onboarding_steps")
        .select(
          "id, cohort_id, slug, category, title, description, command_snippet, required, sort_order, is_active, created_by, created_at, updated_at",
        )
        .is("cohort_id", null)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      return {
        membership: null,
        diagnosticAttempts: [],
        currentAttempt: null,
        activePathway: null,
        onboardingSteps: (globalSteps || []) as OnboardingStepRecord[],
        stepCompletions: [],
      };
    }

    const memberRow = memberRows[0];
    const cohortInfo = Array.isArray(memberRow.cohorts)
      ? memberRow.cohorts[0]
      : memberRow.cohorts;

    const membership = {
      id: memberRow.id,
      cohort_id: memberRow.cohort_id,
      cohort_name: cohortInfo?.name || "Vedam Cohort",
      cohort_code: cohortInfo?.code || "C01",
      academic_year: memberRow.academic_year,
      status: memberRow.status,
    };

    // All reads depend only on the selected membership.
    const [
      { data: attempts, error: attemptsError },
      { data: pathways, error: pathwayError },
      { data: steps, error: stepsError },
      { data: completions, error: completionsError },
    ] = await Promise.all([
      supabase
        .from("diagnostic_attempts")
        .select(
          "id, membership_id, attempt_number, status, git_evidence, code_evidence, debugging_evidence, submitted_at, recommended_pathway, feedback, reattempt_plan, assessed_by, assessed_at, created_at, updated_at",
        )
        .eq("membership_id", membership.id)
        .order("attempt_number", { ascending: false }),
      supabase
        .from("pathway_assignments")
        .select(
          "id, membership_id, pathway, reason, diagnostic_attempt_id, assigned_by, started_at, ended_at",
        )
        .eq("membership_id", membership.id)
        .is("ended_at", null)
        .order("started_at", { ascending: false })
        .limit(1),
      supabase
        .from("onboarding_steps")
        .select(
          "id, cohort_id, slug, category, title, description, command_snippet, required, sort_order, is_active, created_by, created_at, updated_at",
        )
        .or(`cohort_id.is.null,cohort_id.eq.${membership.cohort_id}`)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("onboarding_step_completions")
        .select("id, membership_id, step_id, completed_at, completed_by")
        .eq("membership_id", membership.id),
    ]);

    if (attemptsError) {
      console.error("[GET_DIAGNOSTIC_ATTEMPTS_ERROR]", attemptsError.message);
    }
    if (stepsError) {
      console.error("[GET_ONBOARDING_STEPS_ERROR]", stepsError.message);
    }
    if (completionsError) {
      console.error(
        "[GET_ONBOARDING_COMPLETIONS_ERROR]",
        completionsError.message,
      );
    }

    const diagnosticAttempts = (attempts || []) as DiagnosticAttempt[];
    const currentAttempt = diagnosticAttempts[0] || null;

    if (pathwayError) {
      console.error("[GET_PATHWAY_ASSIGNMENT_ERROR]", pathwayError.message);
    }

    const activePathway: PathwayAssignment | null =
      pathways && pathways.length > 0
        ? (pathways[0] as PathwayAssignment)
        : null;

    return {
      membership,
      diagnosticAttempts,
      currentAttempt,
      activePathway,
      onboardingSteps: (steps || []) as OnboardingStepRecord[],
      stepCompletions: (completions || []) as OnboardingStepCompletionRecord[],
    };
  } catch (err) {
    console.error("[GET_STUDENT_ONBOARDING_UNEXPECTED]", err);
    return {
      membership: null,
      diagnosticAttempts: [],
      currentAttempt: null,
      activePathway: null,
      onboardingSteps: [],
      stepCompletions: [],
      error: "An unexpected error occurred while loading onboarding data.",
    };
  }
}
