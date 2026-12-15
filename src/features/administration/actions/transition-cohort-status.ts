"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  validateTransitionCohortStatusInput,
  type TransitionCohortStatusInput,
  type CohortActionResult,
} from "../types/cohorts";

/**
 * Server Action for transitioning cohort lifecycle status (A01 desk).
 *
 * Enforces PostgreSQL authority via trigger cohorts_guard_status:
 * - Requires active `governance` role grant.
 * - Transitioning to 'scheduled', 'active', 'paused', or 'completed' requires:
 *   1. Launch decision D03 (Timezone) must be resolved.
 *   2. An approved calendar version must exist for this cohort.
 * - Pausing preserves all existing records, submissions, and balances.
 */
export async function transitionCohortStatus(
  input: TransitionCohortStatusInput,
): Promise<CohortActionResult> {
  const validation = validateTransitionCohortStatusInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors
        ? Object.fromEntries(
            Object.entries(validation.fieldErrors).map(([k, v]) => [
              k,
              v[0] ?? "",
            ]),
          )
        : undefined,
      error: validation.error ?? "Invalid cohort status transition parameters.",
    };
  }

  const { cohortId, targetStatus } = validation.data;

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error:
          "Authentication required. Please sign in to change cohort status.",
      };
    }

    // Require governance role (global or scoped to this cohort)
    const authResult = await getUserAuthorization(supabase, user.id);
    const isGovernance =
      authResult.isAuthorized &&
      (authResult.activeRoles || []).some(
        (r) =>
          r.role === "governance" &&
          (r.scope_type === "global" ||
            (r.scope_type === "cohort" && r.scope_id === cohortId)),
      );

    if (!isGovernance) {
      return {
        success: false,
        error:
          "Unauthorized: transitioning cohort lifecycle status requires an active governance role grant.",
      };
    }

    // Pre-checks if moving to scheduled, active, paused, or completed
    if (["scheduled", "active", "paused", "completed"].includes(targetStatus)) {
      // 1. Check D03
      const { data: d03Decision } = await supabase
        .from("policy_decisions")
        .select("status")
        .eq("code", "D03")
        .maybeSingle();

      if (d03Decision?.status !== "resolved") {
        return {
          success: false,
          error:
            "Status transition blocked: launch decision D03 (Operational Timezone) remains unresolved. Governance must resolve D03 before a cohort can be scheduled or launched.",
        };
      }

      // 2. Check approved calendar
      const { data: approvedCal } = await supabase
        .from("cohort_calendar_versions")
        .select("id")
        .eq("cohort_id", cohortId)
        .eq("status", "approved")
        .maybeSingle();

      if (!approvedCal) {
        return {
          success: false,
          error: `Status transition blocked: this cohort needs an approved calendar version before it can be set to "${targetStatus}".`,
        };
      }
    }

    const { error: updateError } = await supabase
      .from("cohorts")
      .update({
        status: targetStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", cohortId);

    if (updateError) {
      if (updateError.message.includes("D03")) {
        return {
          success: false,
          error:
            "Transition blocked: decision D03 must be resolved in the policy catalogue.",
        };
      }
      return {
        success: false,
        error: updateError.message,
      };
    }

    revalidatePath("/settings/cohorts");
    revalidatePath(`/settings/cohorts/${cohortId}`);
    revalidatePath("/apply");

    return { success: true };
  } catch (err) {
    console.error("[TRANSITION_COHORT_STATUS_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while updating cohort status.",
    };
  }
}
