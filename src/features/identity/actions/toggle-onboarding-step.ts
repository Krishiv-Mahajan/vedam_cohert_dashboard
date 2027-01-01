"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateToggleOnboardingStepInput,
  type ToggleOnboardingStepInput,
  type ToggleOnboardingStepResult,
} from "../types/onboarding";

/**
 * Server Action for persisting a student's onboarding checklist step toggle
 * to their cohort membership in Supabase.
 */
export async function toggleOnboardingStep(
  input: ToggleOnboardingStepInput,
): Promise<ToggleOnboardingStepResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "You must be signed in to save onboarding progress.",
      };
    }

    const validation = validateToggleOnboardingStepInput(input);
    if (!validation.valid || !validation.data) {
      return {
        success: false,
        fieldErrors: validation.fieldErrors,
        error: "Invalid onboarding checklist toggle request.",
      };
    }

    const { membership_id, step_id, completed } = validation.data;

    const { data, error } = await supabase.rpc(
      "toggle_onboarding_step_completion",
      {
        p_membership_id: membership_id,
        p_step_id: step_id,
        p_completed: completed,
      },
    );

    if (error) {
      console.error("[TOGGLE_ONBOARDING_STEP_ERROR]", error.message);
      return {
        success: false,
        error: error.message || "Failed to save onboarding step progress.",
      };
    }

    const result = data as {
      membership_id: string;
      step_id: string;
      completed: boolean;
      completed_at: string | null;
    } | null;

    revalidatePath("/onboarding");
    revalidatePath("/welcome");

    return {
      success: true,
      data: result ?? {
        membership_id,
        step_id,
        completed,
        completed_at: completed ? new Date().toISOString() : null,
      },
    };
  } catch (err) {
    console.error("[TOGGLE_ONBOARDING_STEP_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while saving checklist progress.",
    };
  }
}
