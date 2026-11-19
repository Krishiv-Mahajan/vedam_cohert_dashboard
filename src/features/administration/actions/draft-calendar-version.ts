"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateDraftCalendarVersionInput,
  type DraftCalendarVersionInput,
  type CohortActionResult,
} from "../types/cohorts";

/**
 * Server Action for drafting a new calendar version for a cohort (A01/S02).
 *
 * Enforces:
 * - Caller must hold active `governance` or `curriculum_lead` role.
 * - Increments version_number sequentially per cohort.
 * - Sets status strictly to 'draft'.
 * - Records drafted_by as the authenticated user.
 */
export async function draftCalendarVersion(
  input: DraftCalendarVersionInput,
): Promise<CohortActionResult<{ versionId: string }>> {
  const validation = validateDraftCalendarVersionInput(input);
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
      error: validation.error ?? "Invalid calendar version parameters.",
    };
  }

  const { cohortId, startDate, timezone, changeReason } = validation.data;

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
          "Authentication required. Please sign in to draft a calendar version.",
      };
    }

    // Check staff permissions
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
          "Unauthorized: drafting calendar versions requires a governance or curriculum_lead role grant.",
      };
    }

    // Determine next version number for this cohort
    const { data: latestVersion } = await supabase
      .from("cohort_calendar_versions")
      .select("version_number")
      .eq("cohort_id", cohortId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersionNumber = (latestVersion?.version_number ?? 0) + 1;

    // Insert draft calendar version
    const { data: versionRow, error: insertError } = await supabase
      .from("cohort_calendar_versions")
      .insert({
        cohort_id: cohortId,
        version_number: nextVersionNumber,
        status: "draft",
        start_date: startDate,
        timezone,
        change_reason: changeReason,
        drafted_by: user.id,
      })
      .select("id")
      .single();

    if (insertError || !versionRow) {
      return {
        success: false,
        error: insertError?.message ?? "Failed to draft calendar version.",
      };
    }

    revalidatePath(`/settings/cohorts/${cohortId}`);
    revalidatePath("/settings/cohorts");

    return {
      success: true,
      data: { versionId: versionRow.id },
    };
  } catch (err) {
    console.error("[DRAFT_CALENDAR_VERSION_UNEXPECTED]", err);
    return {
      success: false,
      error:
        "An unexpected error occurred while drafting the calendar version.",
    };
  }
}
