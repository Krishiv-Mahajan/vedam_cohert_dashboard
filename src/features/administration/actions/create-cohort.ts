"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateCreateCohortInput,
  type CreateCohortInput,
  type CohortActionResult,
} from "../types/cohorts";

/**
 * Server Action for drafting a new cohort (A01 desk).
 *
 * Enforces:
 * - Caller must hold active `governance` or `curriculum_lead` role.
 * - Intake rules: Intake 1 allows mixed years (e.g. [1, 2]); later intakes admit Year 1 only.
 * - Initial status is strictly 'draft'.
 * - Initializes default cohort_tracks entries for all active tracks in 'planned' status.
 */
export async function createCohort(
  input: CreateCohortInput,
): Promise<CohortActionResult<{ cohortId: string }>> {
  const validation = validateCreateCohortInput(input);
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
      error: validation.error ?? "Invalid cohort parameters.",
    };
  }

  const {
    code,
    name,
    intakeNumber,
    eligibleAcademicYears,
    plannedDays,
    plannedSessions,
    summary,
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
        error: "Authentication required. Please sign in to create a cohort.",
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
          "Unauthorized: creating cohorts requires a governance or curriculum_lead role grant.",
      };
    }

    // Insert cohort row
    const { data: cohortRow, error: insertError } = await supabase
      .from("cohorts")
      .insert({
        code,
        name,
        intake_number: intakeNumber,
        eligible_academic_years: eligibleAcademicYears,
        planned_days: plannedDays,
        planned_sessions: plannedSessions,
        summary: summary ?? null,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (insertError || !cohortRow) {
      if (insertError?.code === "23505") {
        return {
          success: false,
          error: `A cohort with code "${code}" or intake number ${intakeNumber} already exists.`,
        };
      }
      if (insertError?.code === "23514") {
        return {
          success: false,
          error:
            "Validation failed: intake rules violation (later cohorts must admit Year 1 only).",
        };
      }
      return {
        success: false,
        error: insertError?.message ?? "Failed to create cohort record.",
      };
    }

    const cohortId = cohortRow.id;

    // Initialize track offerings for all standard tracks
    const { data: activeTracks } = await supabase
      .from("tracks")
      .select("id")
      .eq("is_active", true);

    if (activeTracks && activeTracks.length > 0) {
      const trackOfferings = activeTracks.map((tr) => ({
        cohort_id: cohortId,
        track_id: tr.id,
        status: "planned" as const,
        capacity: 30, // Default sensible planning capacity
      }));

      await supabase.from("cohort_tracks").insert(trackOfferings);
    }

    revalidatePath("/settings/cohorts");
    revalidatePath("/apply");

    return {
      success: true,
      data: { cohortId },
    };
  } catch (err) {
    console.error("[CREATE_COHORT_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while creating the cohort.",
    };
  }
}
