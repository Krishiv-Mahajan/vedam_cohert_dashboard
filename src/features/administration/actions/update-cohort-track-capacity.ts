"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessCohortAdmin } from "../utils/admin-authorization";
import {
  validateUpdateCohortTrackCapacityInput,
  type UpdateCohortTrackCapacityInput,
  type CohortActionResult,
} from "../types/cohorts";

/**
 * Server Action for configuring track capacity and enrollment status (A01 desk).
 *
 * Enforces:
 * - Caller must hold active `governance` or `curriculum_lead` role.
 * - Updates cohort_tracks offering capacity and status ('planned', 'open', 'full', 'closed').
 */
export async function updateCohortTrackCapacity(
  input: UpdateCohortTrackCapacityInput,
): Promise<CohortActionResult> {
  const validation = validateUpdateCohortTrackCapacityInput(input);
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
      error: validation.error ?? "Invalid track capacity parameters.",
    };
  }

  const { cohortTrackId, cohortId, capacity, status } = validation.data;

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
          "Authentication required. Please sign in to update track capacity.",
      };
    }

    // Fetch cohort_track to resolve parent cohort for scope authorization
    const { data: ctRow, error: ctError } = await supabase
      .from("cohort_tracks")
      .select("id, cohort_id")
      .eq("id", cohortTrackId)
      .maybeSingle();

    if (ctError || !ctRow) {
      return {
        success: false,
        error: "Cohort track not found.",
      };
    }

    // Check staff permissions with cohort scope verification
    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessCohortAdmin(authResult, ctRow.cohort_id)) {
      return {
        success: false,
        error:
          "Unauthorized: managing track capacity requires a governance or scoped curriculum_lead role grant.",
      };
    }

    // Capacity integrity check: capacity cannot be reduced below actively placed students
    if (capacity !== null && capacity !== undefined) {
      const { count: placedCount, error: countError } = await supabase
        .from("track_placements")
        .select("id", { count: "exact", head: true })
        .eq("cohort_track_id", cohortTrackId)
        .eq("status", "active");

      if (
        !countError &&
        placedCount !== null &&
        placedCount !== undefined &&
        capacity < placedCount
      ) {
        return {
          success: false,
          error: `Cannot reduce track capacity to ${capacity}: ${placedCount} students are already placed in this track. Reassign placed students before reducing capacity.`,
        };
      }
    }

    // Call database command RPC for transactional lock and concurrency integrity
    const { error: rpcError } = await supabase.rpc(
      "update_cohort_track_capacity",
      {
        p_cohort_track_id: cohortTrackId,
        p_cohort_id: cohortId,
        p_capacity: capacity ?? null,
        p_status: status,
      },
    );

    if (rpcError) {
      // Fail closed if the database migration/RPC has not been applied
      if (
        rpcError.message.includes("function") &&
        rpcError.message.includes("does not exist")
      ) {
        return {
          success: false,
          error:
            "Database operation failed: track capacity RPC is unavailable. Please ensure database migration 20261120210000_f30_track_capacity_guard is applied.",
        };
      }

      return {
        success: false,
        error: rpcError.message,
      };
    }

    revalidatePath(`/settings/cohorts/${cohortId}`);

    return { success: true };
  } catch (err) {
    console.error("[UPDATE_TRACK_CAPACITY_UNEXPECTED]", err);
    return {
      success: false,
      error: "An unexpected error occurred while updating track capacity.",
    };
  }
}
