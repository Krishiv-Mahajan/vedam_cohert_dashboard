"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  validateTransferStudentInput,
  canDecideTrackTransfer,
  type TransferStudentInput,
  type PlacementActionResult,
} from "../types/placements";

/**
 * Server Action for Supported Student Track Transfer (F08 / W02).
 *
 * Enforces:
 * - Caller authentication and capability-based authorization.
 * - Separation of duties: staff members cannot transfer themselves between tracks.
 * - Current placement must exist and must differ from target track.
 * - Cutoff enforcement: Transfers after programme Day 49 strictly require governance approval.
 * - Target track offering must be open and have remaining capacity.
 * - Atomically ends previous placement with full audit context, links historical row,
 *   unassigns former pod membership, and activates new placement in target track.
 * - Emits audit trail: `placement.track.transferred`.
 */
export async function transferStudentTrack(
  input: TransferStudentInput,
): Promise<PlacementActionResult> {
  const validation = validateTransferStudentInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      error: validation.error ?? "Invalid track transfer parameters.",
      fieldErrors: validation.fieldErrors,
    };
  }

  const { membershipId, targetCohortTrackId, reason, readinessSummary } =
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
        error: "Authentication required. Please sign in to transfer students.",
      };
    }

    // 1. Fetch target cohort_track offering
    const { data: targetTrack, error: targetError } = await supabase
      .from("cohort_tracks")
      .select("id, cohort_id, track_id, capacity, status")
      .eq("id", targetCohortTrackId)
      .maybeSingle();

    if (targetError || !targetTrack) {
      return {
        success: false,
        error: "Target cohort track offering not found.",
      };
    }

    // 2. Fetch candidate membership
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

    if (memberRow.cohort_id !== targetTrack.cohort_id) {
      return {
        success: false,
        error: "The target track offering belongs to a different cohort.",
      };
    }

    if (memberRow.status !== "active") {
      return {
        success: false,
        error: `Only active cohort members can be transferred (student status is ${memberRow.status}).`,
      };
    }

    // 3. Separation of duties check: Staff cannot transfer themselves
    if (memberRow.user_id === user.id) {
      return {
        success: false,
        error:
          "Separation of duties: staff members cannot transfer themselves between tracks.",
      };
    }

    // 4. Verify candidate has an active current placement
    const { data: currentPlacement, error: placementError } = await supabase
      .from("track_placements")
      .select("id, cohort_track_id")
      .eq("membership_id", membershipId)
      .eq("status", "active")
      .maybeSingle();

    if (placementError || !currentPlacement) {
      return {
        success: false,
        error:
          "Member does not have an active placement to transfer from. Please use initial placement instead.",
      };
    }

    if (currentPlacement.cohort_track_id === targetCohortTrackId) {
      return {
        success: false,
        error: "Member is already placed in this track.",
      };
    }

    // 5. Query programme day to evaluate Day 49 transfer window cutoff
    const { data: programmeDay } = await supabase.rpc("cohort_programme_day", {
      p_cohort_id: memberRow.cohort_id,
    });

    // 6. Server-side role authorization & Day 49 cutoff check
    const authResult = await getUserAuthorization(supabase, user.id);
    const authCheck = canDecideTrackTransfer(
      authResult,
      memberRow.cohort_id,
      programmeDay,
      targetTrack.id,
      targetTrack.track_id,
    );

    if (!authCheck.permitted) {
      return {
        success: false,
        error:
          authCheck.reason ??
          "Unauthorized: track transfer requires governance or scoped track leadership.",
      };
    }

    // 7. Target track status check
    if (targetTrack.status !== "open") {
      return {
        success: false,
        error: `Target track offering is ${targetTrack.status}; choose an alternative or bridge plan.`,
      };
    }

    // 8. Atomic transfer via PostgreSQL command RPC
    const { data: placementId, error: rpcError } = await supabase.rpc(
      "place_in_track",
      {
        p_membership_id: membershipId,
        p_cohort_track_id: targetCohortTrackId,
        p_reason: reason,
        p_readiness_summary: readinessSummary ?? undefined,
      },
    );

    if (rpcError) {
      console.error(
        "[TRANSFER_TRACK_RPC_ERROR]",
        rpcError.message,
        rpcError.details,
      );
      return {
        success: false,
        error: rpcError.message || "Failed to execute track transfer.",
      };
    }

    // 9. Revalidate paths
    revalidatePath(`/settings/cohorts/${targetTrack.cohort_id}`);
    revalidatePath("/settings/cohorts");

    return {
      success: true,
      placementId: placementId as string,
    };
  } catch (err) {
    console.error("[TRANSFER_STUDENT_TRACK_UNEXPECTED_ERROR]", err);
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during track transfer.",
    };
  }
}
