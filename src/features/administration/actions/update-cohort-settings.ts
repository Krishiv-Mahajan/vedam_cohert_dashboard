"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import {
  validateUpdateCohortSettingsInput,
  type UpdateCohortSettingsInput,
  type CohortActionResult,
} from "../types/cohorts";

/**
 * Server Action for updating cohort metadata and configuration (A01 desk).
 *
 * Enforces:
 * - Caller must hold active `governance` or `curriculum_lead` role.
 * - If cohort is not in 'draft' status, intake rules and plan size are immutable.
 */
export async function updateCohortSettings(
  input: UpdateCohortSettingsInput,
): Promise<CohortActionResult> {
  const validation = validateUpdateCohortSettingsInput(input);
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
      error: validation.error ?? "Invalid cohort update parameters.",
    };
  }

  const {
    cohortId,
    name,
    summary,
    intakeNumber,
    eligibleAcademicYears,
    plannedDays,
    plannedSessions,
  } = validation.data;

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
          "Authentication required. Please sign in to update cohort settings.",
      };
    }

    // Check staff permissions: governance or curriculum_lead required
    const nowIso = new Date().toISOString();
    const { data: userGrants } = await supabase
      .from("role_grants")
      .select("role, status, revoked_at, valid_until")
      .eq("user_id", user.id)
      .eq("status", "active")
      .is("revoked_at", null);

    const hasAuthority = (userGrants || []).some(
      (g) =>
        (!g.valid_until || g.valid_until > nowIso) &&
        (g.role === "governance" || g.role === "curriculum_lead"),
    );

    if (!hasAuthority) {
      return {
        success: false,
        error:
          "Unauthorized: updating cohort settings requires a governance or curriculum_lead role grant.",
      };
    }

    // Fetch existing cohort to verify status
    const { data: existingCohort, error: fetchError } = await supabase
      .from("cohorts")
      .select("status, intake_number")
      .eq("id", cohortId)
      .maybeSingle();

    if (fetchError || !existingCohort) {
      return {
        success: false,
        error: "Cohort not found.",
      };
    }

    const isDraft = existingCohort.status === "draft";

    const updatePayload: Database["public"]["Tables"]["cohorts"]["Update"] = {
      name,
      summary: summary ?? null,
      updated_at: new Date().toISOString(),
    };

    if (isDraft) {
      if (intakeNumber !== undefined)
        updatePayload.intake_number = intakeNumber;
      if (eligibleAcademicYears !== undefined) {
        // Enforce intake 1 vs later intakes rule
        const effIntake = intakeNumber ?? existingCohort.intake_number;
        if (
          effIntake > 1 &&
          (eligibleAcademicYears.length !== 1 || eligibleAcademicYears[0] !== 1)
        ) {
          return {
            success: false,
            error:
              "Later intakes (intake > 1) must admit first-year students only (Year 1).",
          };
        }
        updatePayload.eligible_academic_years = eligibleAcademicYears;
      }
      if (plannedDays !== undefined) updatePayload.planned_days = plannedDays;
      if (plannedSessions !== undefined)
        updatePayload.planned_sessions = plannedSessions;
    }

    const { error: updateError } = await supabase
      .from("cohorts")
      .update(updatePayload)
      .eq("id", cohortId);

    if (updateError) {
      return {
        success: false,
        error: updateError.message,
      };
    }

    revalidatePath("/settings/cohorts");
    revalidatePath(`/settings/cohorts/${cohortId}`);

    return { success: true };
  } catch (err) {
    console.error("[UPDATE_COHORT_SETTINGS_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while updating the cohort.",
    };
  }
}
