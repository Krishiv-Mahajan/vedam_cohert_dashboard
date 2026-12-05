"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessCohortAdmin } from "../utils/admin-authorization";
import {
  validateAddCalendarPauseInput,
  type AddCalendarPauseInput,
  type CohortActionResult,
} from "../types/cohorts";

/**
 * Server Action for adding a scheduled pause to a draft calendar version (A01/S02).
 *
 * Enforces:
 * - Caller must hold active `governance` or `curriculum_lead` role.
 * - Pauses can only be added to a DRAFT calendar version (per DB trigger guard_calendar_pause).
 * - Pauses cannot overlap on the same calendar version (per DB exclude constraint).
 */
export async function addCalendarPause(
  input: AddCalendarPauseInput,
): Promise<CohortActionResult<{ pauseId: string }>> {
  const validation = validateAddCalendarPauseInput(input);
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
      error: validation.error ?? "Invalid calendar pause parameters.",
    };
  }

  const { calendarVersionId, startDate, endDate, reason } = validation.data;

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
          "Authentication required. Please sign in to record a calendar pause.",
      };
    }

    // Verify parent calendar version status
    const { data: calendarVersion, error: calError } = await supabase
      .from("cohort_calendar_versions")
      .select("cohort_id, status")
      .eq("id", calendarVersionId)
      .maybeSingle();

    if (calError || !calendarVersion) {
      return {
        success: false,
        error: "Calendar version not found.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessCohortAdmin(authResult, calendarVersion.cohort_id)) {
      return {
        success: false,
        error:
          "Unauthorized: recording calendar pauses requires a governance or scoped curriculum_lead role grant.",
      };
    }

    if (calendarVersion.status !== "draft") {
      return {
        success: false,
        error:
          "Pauses can only be added or modified on a draft calendar version. Approved calendar versions are immutable.",
      };
    }

    // Format Postgres daterange: inclusive [start, end]
    const daterangeStr = `[${startDate},${endDate}]`;

    const { data: pauseRow, error: insertError } = await supabase
      .from("cohort_calendar_pauses")
      .insert({
        calendar_version_id: calendarVersionId,
        paused_dates: daterangeStr,
        reason,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (insertError || !pauseRow) {
      if (insertError?.code === "23P01") {
        return {
          success: false,
          error:
            "This pause dates range overlaps with an existing pause on this calendar version.",
        };
      }
      return {
        success: false,
        error: insertError?.message ?? "Failed to add calendar pause.",
      };
    }

    revalidatePath(`/settings/cohorts/${calendarVersion.cohort_id}`);

    return {
      success: true,
      data: { pauseId: pauseRow.id },
    };
  } catch (err) {
    console.error("[ADD_CALENDAR_PAUSE_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while adding the calendar pause.",
    };
  }
}
