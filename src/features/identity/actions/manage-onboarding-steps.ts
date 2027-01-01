"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "../queries/get-user-authorization";
import {
  validateSaveOnboardingStepInput,
  type OnboardingStepRecord,
  type SaveOnboardingStepInput,
  type SaveOnboardingStepResult,
} from "../types/onboarding";
import type { Database } from "@/types/database";

function canManageOnboardingSteps(
  activeRoles: Array<{
    role: Database["public"]["Enums"]["app_role"];
    scope_type: Database["public"]["Enums"]["grant_scope_type"];
    scope_id: string | null;
  }>,
  cohortId: string | null,
): boolean {
  const allowedRoles = new Set<Database["public"]["Enums"]["app_role"]>([
    "platform_admin",
    "governance",
    "curriculum_lead",
  ]);

  if (
    activeRoles.some(
      (r) => allowedRoles.has(r.role) && r.scope_type === "global",
    )
  ) {
    return true;
  }

  if (!cohortId) {
    return false;
  }

  return activeRoles.some(
    (r) =>
      allowedRoles.has(r.role) &&
      r.scope_type === "cohort" &&
      r.scope_id === cohortId,
  );
}

/**
 * Server Action for creating or updating an onboarding setup checklist step
 * (global or cohort-scoped) by authorized staff.
 */
export async function saveOnboardingStep(
  input: SaveOnboardingStepInput,
): Promise<SaveOnboardingStepResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "You must be signed in to manage onboarding steps.",
      };
    }

    const validation = validateSaveOnboardingStepInput(input);
    if (!validation.valid || !validation.data) {
      return {
        success: false,
        fieldErrors: validation.fieldErrors,
        error: "Please correct the highlighted fields.",
      };
    }

    const payload = validation.data;
    const authResult = await getUserAuthorization(supabase, user.id);

    if (!authResult.isAuthorized || !authResult.isStaff) {
      return {
        success: false,
        error: "Unauthorized: Staff permissions required.",
      };
    }

    // If updating an existing step, verify authorization against its existing cohort_id
    let targetCohortId = payload.cohort_id ?? null;
    if (payload.step_id) {
      const { data: existingStep, error: fetchError } = await supabase
        .from("onboarding_steps")
        .select("id, cohort_id")
        .eq("id", payload.step_id)
        .maybeSingle();

      if (fetchError || !existingStep) {
        return {
          success: false,
          error: "Onboarding step not found.",
        };
      }
      targetCohortId = existingStep.cohort_id;
    }

    if (!canManageOnboardingSteps(authResult.activeRoles, targetCohortId)) {
      return {
        success: false,
        error:
          "Unauthorized: Platform Admin, Governance, or Curriculum Lead role required for this scope.",
      };
    }

    const { data, error } = payload.step_id
      ? await supabase.rpc("update_onboarding_step", {
          p_step_id: payload.step_id,
          p_title: payload.title,
          p_description: payload.description,
          p_category: payload.category,
          p_command_snippet: payload.command_snippet ?? null,
          p_required: payload.required,
          p_sort_order: payload.sort_order,
          p_is_active: payload.is_active ?? true,
          p_reason: payload.reason ?? null,
        })
      : await supabase.rpc("create_onboarding_step", {
          p_cohort_id: targetCohortId,
          p_title: payload.title,
          p_description: payload.description,
          p_category: payload.category,
          p_command_snippet: payload.command_snippet ?? null,
          p_required: payload.required,
          p_sort_order: payload.sort_order,
          p_reason: payload.reason ?? null,
        });

    if (error) {
      console.error("[SAVE_ONBOARDING_STEP_ERROR]", error.message);
      return {
        success: false,
        error: error.message || "Failed to save onboarding step.",
      };
    }

    const rpcResult = data as { step?: OnboardingStepRecord } | null;

    revalidatePath("/onboarding");
    if (targetCohortId) {
      revalidatePath(`/settings/cohorts/${targetCohortId}`);
    }
    revalidatePath("/settings/cohorts");

    return {
      success: true,
      step: rpcResult?.step,
    };
  } catch (err) {
    console.error("[SAVE_ONBOARDING_STEP_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while saving the onboarding step.",
    };
  }
}
