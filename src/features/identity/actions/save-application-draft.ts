"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getApplicationRosterEntry } from "../queries/get-application-roster-entry";
import {
  validateDraftInput,
  type SaveDraftInput,
  type SaveDraftResult,
} from "../types/application";

/**
 * Server Action for creating or updating an applicant's admission application draft.
 *
 * Rules:
 * - Operates strictly under caller JWT with Row Level Security (RLS).
 * - Enforces D07 policy lock: Application status is restricted to 'draft'.
 * - Verifies academic year eligibility against the cohort definition.
 * - Prevents duplicate applications for the same (applicant_id, cohort_id).
 * - Forbids edits if the application is not in 'draft' or 'needs_information' status.
 * - Forbids modifying applicant_id, cohort_id, or decision fields.
 */
export async function saveApplicationDraft(
  input: SaveDraftInput,
): Promise<SaveDraftResult> {
  try {
    const supabase = await createClient();

    // 1. Authenticate caller
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "You must be signed in to save an application draft.",
      };
    }

    // 2. Fetch cohort to verify existence and eligible academic years
    const { data: cohort, error: cohortError } = await supabase
      .from("cohorts")
      .select("id, code, name, status, eligible_academic_years")
      .eq("id", input.cohort_id)
      .single();

    if (cohortError || !cohort) {
      return {
        success: false,
        fieldErrors: { cohort_id: "The selected cohort does not exist." },
      };
    }

    // 3. Validate input payload
    const validation = validateDraftInput(
      input,
      cohort.eligible_academic_years,
    );
    if (!validation.valid || !validation.data) {
      return {
        success: false,
        fieldErrors: validation.fieldErrors,
        error: "Please correct the highlighted fields.",
      };
    }

    const {
      academic_year,
      institution_name,
      programme_of_study,
      statement,
      cohort_id,
      id: providedId,
    } = validation.data;

    const roster = await getApplicationRosterEntry(supabase, user.email);
    if (
      !roster.entry ||
      (roster.entry.cohort_id && roster.entry.cohort_id !== cohort_id)
    ) {
      return {
        success: false,
        error: roster.error
          ? "Unable to verify your admissions roster entry. Please try again."
          : "Your signed-in account is not on the active roster for this cohort.",
      };
    }
    if (academic_year !== roster.entry.academic_year) {
      return {
        success: false,
        fieldErrors: {
          academic_year: "Use the academic year on your roster entry.",
        },
        error: "Academic year must match your admissions roster entry.",
      };
    }

    // 4. Check for existing application for (applicant_id, cohort_id)
    const { data: existingApps, error: fetchError } = await supabase
      .from("applications")
      .select("id, applicant_id, cohort_id, status, updated_at")
      .eq("applicant_id", user.id)
      .eq("cohort_id", cohort_id)
      .limit(1);

    if (fetchError) {
      console.error("[SAVE_DRAFT_FETCH_ERROR]", fetchError.message);
      return {
        success: false,
        error: "Unable to verify application status. Please try again.",
      };
    }

    const existing =
      existingApps && existingApps.length > 0 ? existingApps[0] : null;

    // Optimistic concurrency safety: if a specific ID was passed, verify it matches an existing draft
    if (providedId && (!existing || existing.id !== providedId)) {
      return {
        success: false,
        error: "Application record conflict. Please refresh the page.",
      };
    }

    if (existing) {
      // Prevent editing if application is already submitted or under review
      if (
        existing.status !== "draft" &&
        existing.status !== "needs_information"
      ) {
        return {
          success: false,
          error: `Application has already been ${existing.status} and cannot be modified.`,
          isLocked: true,
        };
      }

      // Update existing draft with atomic status check to prevent race with reviewer transitions
      const { data: updated, error: updateError } = await supabase
        .from("applications")
        .update({
          academic_year,
          institution_name,
          programme_of_study,
          statement,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .eq("applicant_id", user.id)
        .in("status", ["draft", "needs_information"])
        .select("id, status, updated_at")
        .maybeSingle();

      if (updateError) {
        console.error("[SAVE_DRAFT_UPDATE_ERROR]", updateError?.message);
        return {
          success: false,
          error: "Failed to update application draft. Please try again.",
        };
      }

      if (!updated) {
        // Record was either concurrently transitioned to a locked status or deleted
        return {
          success: false,
          error:
            "Application status was modified concurrently and can no longer be edited.",
          isLocked: true,
        };
      }

      revalidatePath("/apply");
      return {
        success: true,
        data: {
          id: updated.id,
          status: updated.status,
          updated_at: updated.updated_at,
        },
      };
    }

    // 5. Create new draft application
    const { data: inserted, error: insertError } = await supabase
      .from("applications")
      .insert({
        applicant_id: user.id,
        cohort_id,
        academic_year,
        institution_name,
        programme_of_study,
        statement,
        status: "draft",
      })
      .select("id, status, updated_at")
      .maybeSingle();

    if (insertError) {
      // Handle unique constraint race (23505: applications_applicant_cohort_key)
      if (insertError.code === "23505") {
        const { data: raceExisting } = await supabase
          .from("applications")
          .select("id, status, updated_at")
          .eq("applicant_id", user.id)
          .eq("cohort_id", cohort_id)
          .maybeSingle();

        if (raceExisting) {
          if (
            raceExisting.status !== "draft" &&
            raceExisting.status !== "needs_information"
          ) {
            return {
              success: false,
              error: `Application has already been ${raceExisting.status} and cannot be modified.`,
              isLocked: true,
            };
          }

          const { data: updatedRace, error: updateRaceError } = await supabase
            .from("applications")
            .update({
              academic_year,
              institution_name,
              programme_of_study,
              statement,
              updated_at: new Date().toISOString(),
            })
            .eq("id", raceExisting.id)
            .eq("applicant_id", user.id)
            .in("status", ["draft", "needs_information"])
            .select("id, status, updated_at")
            .maybeSingle();

          if (!updateRaceError && updatedRace) {
            revalidatePath("/apply");
            return {
              success: true,
              data: {
                id: updatedRace.id,
                status: updatedRace.status,
                updated_at: updatedRace.updated_at,
              },
            };
          }

          if (!updatedRace) {
            return {
              success: false,
              error:
                "Application status was modified concurrently and can no longer be edited.",
              isLocked: true,
            };
          }
        }
      }

      console.error("[SAVE_DRAFT_INSERT_ERROR]", insertError?.message);
      return {
        success: false,
        error: "Failed to create application draft. Please try again.",
      };
    }

    if (!inserted) {
      return {
        success: false,
        error: "Failed to create application draft. Please try again.",
      };
    }

    revalidatePath("/apply");
    return {
      success: true,
      data: {
        id: inserted.id,
        status: inserted.status,
        updated_at: inserted.updated_at,
      },
    };
  } catch (err) {
    console.error("[SAVE_DRAFT_UNHANDLED_ERROR]", err);
    return {
      success: false,
      error: "An unexpected server error occurred while saving your draft.",
    };
  }
}
