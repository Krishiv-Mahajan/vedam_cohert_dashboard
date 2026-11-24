"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  validatePlaceStudentInput,
  canDecideTrackPlacement,
  type PlaceStudentInput,
  type PlacementActionResult,
} from "../types/placements";

/**
 * Server Action for Authoritative Student Track Placement (F08 / W02).
 *
 * Enforces:
 * - Caller authentication and capability-based authorization (governance, curriculum_lead, or scoped track_lead).
 * - Separation of duties: staff members cannot place themselves into a track.
 * - Target candidate must hold active cohort membership.
 * - Target track offering must be open and have remaining capacity.
 * - Executes atomic database command RPC `public.place_in_track` under PostgreSQL row-level locks.
 * - Idempotency and conflict safety: rejects if member is already placed (use transfer workflow instead).
 * - Records audit trail: `placement.track.assigned`.
 */
export async function placeStudentInTrack(
  input: PlaceStudentInput,
): Promise<PlacementActionResult> {
  const validation = validatePlaceStudentInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      error: validation.error ?? "Invalid track placement parameters.",
      fieldErrors: validation.fieldErrors,
    };
  }

  const { membershipId, cohortTrackId, reason, readinessSummary } =
    validation.data;

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required. Please sign in to place students.",
      };
    }

    // 1. Fetch cohort_track offering to resolve cohort and track scope
    const { data: ctRow, error: ctError } = await supabase
      .from("cohort_tracks")
      .select("id, cohort_id, track_id, capacity, status")
      .eq("id", cohortTrackId)
      .maybeSingle();

    if (ctError || !ctRow) {
      return {
        success: false,
        error: "Target cohort track offering not found.",
      };
    }

    // 2. Fetch candidate membership to verify active status and cohort match
    const { data: memberRow, error: memberError } = await supabase
      .from("cohort_memberships")
      .select("id, cohort_id, user_id, status")
      .eq("id", membershipId)
      .maybeSingle();

    if (memberError || !memberRow) {
      return {
        success: false,
        error: "Cohort membership not found.",
      };
    }

    if (memberRow.cohort_id !== ctRow.cohort_id) {
      return {
        success: false,
        error: "The track offering belongs to a different cohort.",
      };
    }

    if (memberRow.status !== "active") {
      return {
        success: false,
        error: `Only active cohort members can be placed (student status is ${memberRow.status}).`,
      };
    }

    // 3. Separation of duties check: Staff cannot place themselves
    if (memberRow.user_id === user.id) {
      return {
        success: false,
        error:
          "Separation of duties: staff members cannot place themselves into a track.",
      };
    }

    // 4. Server-side role authorization check
    const authResult = await getUserAuthorization(supabase, user.id);
    const authCheck = canDecideTrackPlacement(
      authResult,
      ctRow.cohort_id,
      ctRow.id,
      ctRow.track_id,
    );
    if (!authCheck.permitted) {
      return {
        success: false,
        error:
          authCheck.reason ??
          "Unauthorized: track placement requires governance, curriculum_lead, or the track's track_lead role.",
      };
    }

    // 5. Track offering status check
    if (ctRow.status !== "open") {
      return {
        success: false,
        error: `Track offering is ${ctRow.status}; choose an alternative or bridge plan.`,
      };
    }

    // 6. Check existing active placement
    const { data: currentPlacement } = await supabase
      .from("track_placements")
      .select("id, cohort_track_id")
      .eq("membership_id", membershipId)
      .eq("status", "active")
      .maybeSingle();

    if (currentPlacement) {
      if (currentPlacement.cohort_track_id === cohortTrackId) {
        return {
          success: false,
          error: "Member is already placed in this track.",
        };
      }
      return {
        success: false,
        error:
          "Member is already placed in another track. Please use the track transfer workflow instead.",
      };
    }

    // 7. Atomic placement via PostgreSQL command RPC
    const { data: placementId, error: rpcError } = await supabase.rpc(
      "place_in_track",
      {
        p_membership_id: membershipId,
        p_cohort_track_id: cohortTrackId,
        p_reason: reason,
        p_readiness_summary: readinessSummary ?? undefined,
      },
    );

    if (rpcError) {
      console.error(
        "[PLACE_IN_TRACK_RPC_ERROR]",
        rpcError.message,
        rpcError.details,
      );
      return {
        success: false,
        error: rpcError.message || "Failed to execute track placement.",
      };
    }

    // 8. Revalidate paths
    revalidatePath(`/settings/cohorts/${ctRow.cohort_id}`);
    revalidatePath("/settings/cohorts");

    return {
      success: true,
      placementId: placementId as string,
    };
  } catch (err) {
    console.error("[PLACE_STUDENT_IN_TRACK_UNEXPECTED_ERROR]", err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during track placement.",
    };
  }
}
