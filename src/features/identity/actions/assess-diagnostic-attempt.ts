"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "../queries/get-user-authorization";
import { canAccessDiagnosticsReview } from "../queries/get-cohort-diagnostics";
import {
  validateAssessDiagnosticInput,
  type AssessDiagnosticInput,
  type AssessDiagnosticResult,
} from "../types/onboarding";

/**
 * Server Action for assessing a student's onboarding diagnostic attempt (F04 / W13).
 *
 * Enforces PostgreSQL database authority:
 * - Invokes public.assess_diagnostic_attempt(...) command RPC.
 * - Caller must hold an active 'governance' or 'curriculum_lead' role for the cohort.
 * - Enforces separation of duties (learners cannot assess their own diagnostic).
 * - Enforces attempt state invariant (must be 'submitted' to be assessed).
 * - Atomically marks attempt 'assessed', sets pathway, updates active pathway, and records audit logs.
 * - Revalidates onboarding and cohort management routes upon success.
 */
export async function assessDiagnosticAttempt(
  input: AssessDiagnosticInput,
): Promise<AssessDiagnosticResult> {
  // 1. Validate input structure
  const validation = validateAssessDiagnosticInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: "Invalid diagnostic assessment parameters.",
    };
  }

  const { attempt_id, pathway, feedback, reattempt_plan, reason } =
    validation.data;

  try {
    const supabase = await createClient();

    // 2. Authenticate caller
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error:
          "Authentication required. Please sign in to assess this diagnostic.",
      };
    }

    // 3. Fetch diagnostic attempt record with membership to verify existence, state, and learner identity
    const { data: attemptData, error: fetchError } = await supabase
      .from("diagnostic_attempts")
      .select(
        `
        id,
        membership_id,
        attempt_number,
        status,
        cohort_memberships!inner (
          id,
          cohort_id,
          user_id,
          status
        )
      `,
      )
      .eq("id", attempt_id)
      .maybeSingle();

    if (fetchError || !attemptData) {
      return {
        success: false,
        error: "Diagnostic attempt not found.",
      };
    }

    const membership = Array.isArray(attemptData.cohort_memberships)
      ? attemptData.cohort_memberships[0]
      : attemptData.cohort_memberships;

    if (!membership) {
      return {
        success: false,
        error: "Associated cohort membership not found.",
      };
    }

    // 4. Separation of duties pre-check: learners cannot assess their own diagnostic
    if (membership.user_id === user.id) {
      return {
        success: false,
        error:
          "Separation of duties: learners cannot assess their own diagnostic attempt.",
      };
    }

    // 5. Verify attempt status transition invariant
    if (attemptData.status === "draft") {
      return {
        success: false,
        error:
          "Draft diagnostic attempts cannot be assessed. The learner must submit their diagnostic first.",
      };
    }

    if (attemptData.status === "assessed") {
      return {
        success: false,
        error: "This diagnostic attempt has already been assessed.",
      };
    }

    // 6. Verify cohort membership is eligible (active or paused)
    if (membership.status !== "active" && membership.status !== "paused") {
      return {
        success: false,
        error: `Cannot assess diagnostic for membership with status ${membership.status}.`,
      };
    }

    // 7. Authorize caller role and cohort scope
    const authResult = await getUserAuthorization(supabase, user.id);
    if (!authResult.isAuthorized || !authResult.isStaff) {
      return {
        success: false,
        error: "Unauthorized: staff permissions required.",
      };
    }

    const { permitted } = canAccessDiagnosticsReview(
      authResult.activeRoles,
      membership.cohort_id,
    );

    if (!permitted) {
      return {
        success: false,
        error:
          "Unauthorized: you do not hold governance or curriculum lead permissions for this cohort.",
      };
    }

    // 8. Invoke PostgreSQL command RPC: public.assess_diagnostic_attempt(...)
    const { data: rpcResult, error: rpcError } = await supabase.rpc(
      "assess_diagnostic_attempt",
      {
        p_attempt_id: attempt_id,
        p_pathway: pathway,
        p_feedback: feedback,
        p_reattempt_plan: reattempt_plan ?? undefined,
        p_reason: reason ?? undefined,
      },
    );

    if (rpcError) {
      console.error("[ASSESS_DIAGNOSTIC_RPC_ERROR]", rpcError.message);

      if (rpcError.code === "42501") {
        if (rpcError.message.includes("Learners cannot assess")) {
          return {
            success: false,
            error:
              "Separation of duties: learners cannot assess their own diagnostic.",
          };
        }
        return {
          success: false,
          error:
            "Permission denied: governance or curriculum lead role required for this cohort.",
        };
      }

      return {
        success: false,
        error: rpcError.message || "Failed to assess diagnostic attempt.",
      };
    }

    // 9. Revalidate cache
    try {
      revalidatePath("/onboarding");
      if (membership.cohort_id) {
        revalidatePath(`/settings/cohorts/${membership.cohort_id}`);
      }
    } catch {
      // revalidatePath may not run in test environments
    }

    const typedResult = rpcResult as unknown as {
      success: boolean;
      attempt_id: string;
      membership_id: string;
      cohort_id: string;
      pathway: typeof pathway;
      pathway_assignment_id: string;
      assessed_by: string;
      assessed_at: string;
    };

    return {
      success: true,
      data: typedResult,
    };
  } catch (err) {
    console.error("[ASSESS_DIAGNOSTIC_UNEXPECTED_ERROR]", err);
    return {
      success: false,
      error: "An unexpected error occurred while assessing diagnostic attempt.",
    };
  }
}
