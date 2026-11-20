"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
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
          "Unauthorized: managing track capacity requires a governance or curriculum_lead role grant.",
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
      // If RPC is pending execution in local/remote DB schema, fall back to table update
      if (
        rpcError.message.includes("function") &&
        rpcError.message.includes("does not exist")
      ) {
        const { error: updateError } = await supabase
          .from("cohort_tracks")
          .update({
            capacity: capacity ?? null,
            status,
            updated_at: new Date().toISOString(),
          })
          .eq("id", cohortTrackId)
          .eq("cohort_id", cohortId);

        if (updateError) {
          return {
            success: false,
            error: updateError.message,
          };
        }
      } else {
        return {
          success: false,
          error: rpcError.message,
        };
      }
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
