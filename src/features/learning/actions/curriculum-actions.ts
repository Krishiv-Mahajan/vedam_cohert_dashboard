"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import type { SaveCurriculumMissionInput } from "../types/curriculum-editor";

export interface ActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Server Action: Save a Mission Draft (New Mission or New Draft Version).
 * Enforces:
 * 1. RBAC: User must have curriculum_lead, track_lead, governance, or platform_admin role.
 * 2. Track scoping: Track Leads can only author missions matching their assigned track.
 * 3. Immutable versions: Existing published/superseded versions cannot be updated in-place;
 *    saving updates creates/modifies a draft version (status = 'draft').
 */
export async function saveMissionDraftAction(
  input: SaveCurriculumMissionInput,
): Promise<ActionResult<{ missionId: string; versionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);

    if (!auth.isAuthorized) {
      return {
        success: false,
        error: "Unauthorized: Active authorization required.",
      };
    }

    const activeRoles = auth.activeRoles || [];
    const isGlobalAdmin = activeRoles.some(
      (r: { role: string; scope_type: string }) =>
        (r.role === "platform_admin" || r.role === "governance") &&
        r.scope_type === "global",
    );
    const isCurriculumLead = activeRoles.some(
      (r: { role: string; scope_type: string }) =>
        r.role === "curriculum_lead" ||
        (r.role === "governance" && r.scope_type === "cohort"),
    );

    // Track lead check
    if (!isGlobalAdmin && !isCurriculumLead) {
      const trackGrants = activeRoles.filter(
        (r: { role: string }) => r.role === "track_lead",
      );
      if (trackGrants.length === 0) {
        return {
          success: false,
          error:
            "Unauthorized: Curriculum editing requires curriculum_lead, track_lead, or governance role.",
        };
      }

      // Track lead cannot create common readiness missions (trackId is null)
      if (!input.trackId) {
        return {
          success: false,
          error:
            "Track Leads cannot create or edit Common Readiness missions (track_id = null).",
        };
      }

      // Must have grant for this specific track
      const hasTrackScope = trackGrants.some(
        (g: { scope_id: string | null; scope_type: string }) =>
          g.scope_id === input.trackId || g.scope_type === "global",
      );
      if (!hasTrackScope) {
        return {
          success: false,
          error:
            "Track Leads may only edit missions belonging to their assigned track.",
        };
      }
    }

    let missionId = input.missionId;

    // 0. Ensure cohort_day exists for (cohort_id, day_number) to satisfy foreign key constraint missions_day_fkey
    const { data: existingDay } = await supabase
      .from("cohort_days")
      .select("id")
      .eq("cohort_id", input.cohortId)
      .eq("day_number", input.dayNumber)
      .maybeSingle();

    if (!existingDay) {
      const { error: createDayError } = await supabase
        .from("cohort_days")
        .insert({
          cohort_id: input.cohortId,
          day_number: input.dayNumber,
          planned_minutes: 90,
          title: `Day ${input.dayNumber}`,
        });

      if (createDayError) {
        return {
          success: false,
          error: `Failed to initialize Day ${input.dayNumber} for this cohort: ${createDayError.message}`,
        };
      }
    }

    // 1. If missionId is not provided, create a new mission record
    if (!missionId) {
      const { data: newMission, error: createMissionError } = await supabase
        .from("missions")
        .insert({
          cohort_id: input.cohortId,
          code: input.code.trim().toUpperCase(),
          day_number: input.dayNumber,
          track_id: input.trackId || null,
          session_id: input.sessionId || null,
          kind: input.kind,
          created_by: user.id,
        })
        .select("id")
        .single();

      if (createMissionError || !newMission) {
        return {
          success: false,
          error:
            createMissionError?.message || "Failed to create mission record.",
        };
      }

      missionId = newMission.id;
    } else {
      // Update mission header details (day_number, track_id, session_id, kind)
      const { error: updateMissionError } = await supabase
        .from("missions")
        .update({
          code: input.code.trim().toUpperCase(),
          day_number: input.dayNumber,
          track_id: input.trackId || null,
          session_id: input.sessionId || null,
          kind: input.kind,
        })
        .eq("id", missionId);

      if (updateMissionError) {
        return {
          success: false,
          error: updateMissionError.message,
        };
      }
    }

    // 2. Manage Version:
    // Check if there is an existing draft version for this mission
    const { data: existingDraft } = await supabase
      .from("mission_versions")
      .select("id, version_number")
      .eq("mission_id", missionId)
      .eq("status", "draft")
      .maybeSingle();

    let versionId: string;

    if (existingDraft) {
      // Update existing draft
      const { error: updateDraftError } = await supabase
        .from("mission_versions")
        .update({
          title: input.title.trim(),
          objective: input.objective?.trim() || null,
          build_target: input.buildTarget?.trim() || null,
          failure_case: input.deliberateFailureCase?.trim() || null,
          evidence_requirements: input.evidenceRequirements?.trim() || null,
          starter_url: input.starterUrl?.trim() || null,
          difficulty: input.difficulty,
          estimated_minutes: input.estimatedMinutes,
          due_day_number: input.dueDayNumber || null,
          change_reason: input.changeReason?.trim() || null,
        })
        .eq("id", existingDraft.id);

      if (updateDraftError) {
        return { success: false, error: updateDraftError.message };
      }
      versionId = existingDraft.id;
    } else {
      // Find highest version number to increment
      const { data: latestVersion } = await supabase
        .from("mission_versions")
        .select("version_number")
        .eq("mission_id", missionId)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextVersionNumber = (latestVersion?.version_number ?? 0) + 1;

      const { data: newVersion, error: createVersionError } = await supabase
        .from("mission_versions")
        .insert({
          mission_id: missionId,
          version_number: nextVersionNumber,
          status: "draft",
          title: input.title.trim(),
          objective: input.objective?.trim() || null,
          build_target: input.buildTarget?.trim() || null,
          failure_case: input.deliberateFailureCase?.trim() || null,
          evidence_requirements: input.evidenceRequirements?.trim() || null,
          starter_url: input.starterUrl?.trim() || null,
          difficulty: input.difficulty,
          estimated_minutes: input.estimatedMinutes,
          due_day_number: input.dueDayNumber || null,
          change_reason: input.changeReason?.trim() || "Initial draft revision",
          drafted_by: user.id,
        })
        .select("id")
        .single();

      if (createVersionError || !newVersion) {
        return {
          success: false,
          error:
            createVersionError?.message || "Failed to create draft version.",
        };
      }
      versionId = newVersion.id;
    }

    // 3. Update Prerequisites if supplied
    if (input.prerequisiteMissionIds !== undefined && missionId) {
      // Delete old prerequisites
      await supabase
        .from("mission_prerequisites")
        .delete()
        .eq("mission_id", missionId);

      // Insert new prerequisites
      if (input.prerequisiteMissionIds.length > 0) {
        const rows = input.prerequisiteMissionIds.map((prereqId) => ({
          mission_id: missionId,
          prerequisite_mission_id: prereqId,
        }));
        const { error: prereqError } = await supabase
          .from("mission_prerequisites")
          .insert(rows);

        if (prereqError) {
          return {
            success: false,
            error: `Prerequisite error: ${prereqError.message}`,
          };
        }
      }
    }

    revalidatePath("/work/curriculum");
    revalidatePath("/app/missions");
    revalidatePath("/app");

    return {
      success: true,
      data: { missionId, versionId },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unexpected error saving mission draft.",
    };
  }
}

/**
 * Server Action: Publish Mission Version.
 * Calls PostgreSQL command RPC: `public.publish_mission_version(p_version_id uuid)`.
 *
 * Invariants:
 * 1. Checks `private.can_author_mission()`.
 * 2. Enforces non-null objective & evidence requirements.
 * 3. Enforces that all prerequisites have a published version.
 * 4. Supersedes old published version without touching student historical submissions.
 * 5. Emits audit log event `learning.mission.published`.
 */
export async function publishMissionVersionAction(
  versionId: string,
): Promise<ActionResult<{ versionId: string }>> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const auth = await getUserAuthorization(supabase, user.id);

    if (!auth.isAuthorized) {
      return {
        success: false,
        error: "Unauthorized: Active authorization required.",
      };
    }

    const { error: rpcError } = await supabase.rpc("publish_mission_version", {
      p_version_id: versionId,
    });

    if (rpcError) {
      return {
        success: false,
        error: rpcError.message,
      };
    }

    revalidatePath("/work/curriculum");
    revalidatePath("/app/missions");
    revalidatePath("/app");

    return {
      success: true,
      data: { versionId },
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unexpected error publishing mission version.",
    };
  }
}
