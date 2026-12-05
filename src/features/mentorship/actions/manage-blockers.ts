"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type {
  CreateBlockerInput,
  TriageBlockerInput,
  BlockerActionResult,
} from "../types/blockers";

/**
 * Server Action: Log a new technical blocker in the student's active pod (F09 / S07).
 * Enforced by RLS `blockers: members raise own blockers in their pod`.
 * Never writes XP or VC.
 */
export async function createBlocker(
  input: CreateBlockerInput,
): Promise<BlockerActionResult> {
  const title = input.title?.trim() || "";
  if (title.length === 0 || title.length > 200) {
    return {
      success: false,
      error: "Blocker title must be between 1 and 200 characters.",
    };
  }

  const descriptionParts: string[] = [];
  if (input.category?.trim()) {
    descriptionParts.push(`Category: ${input.category.trim()}`);
  }
  if (input.severity?.trim()) {
    descriptionParts.push(`Severity: ${input.severity.trim()}`);
  }
  if (input.missionLink?.trim()) {
    descriptionParts.push(`Mission Reference: ${input.missionLink.trim()}`);
  }
  if (input.description?.trim()) {
    descriptionParts.push(input.description.trim());
  }
  const composedDescription = descriptionParts.join("\n\n").slice(0, 10000);

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const { data: created, error: insertError } = await supabase
      .from("blockers")
      .insert({
        pod_id: input.podId,
        membership_id: input.membershipId,
        title,
        description: composedDescription || null,
        status: "open",
      })
      .select("id")
      .single();

    if (insertError) {
      return {
        success: false,
        error: insertError.message || "Failed to log blocker.",
      };
    }

    revalidatePath("/app/pod");
    revalidatePath("/work/pod-blockers");
    return {
      success: true,
      id: created.id,
      message: "Blocker logged to your pod tracker.",
    };
  } catch (err) {
    console.error("[createBlocker] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action: Post an append-only update comment on a pod blocker.
 */
export async function postBlockerUpdate(
  blockerId: string,
  body: string,
): Promise<BlockerActionResult> {
  const trimmed = body?.trim() || "";
  if (trimmed.length === 0 || trimmed.length > 5000) {
    return {
      success: false,
      error: "Update message must be between 1 and 5000 characters.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const { data: created, error: insertError } = await supabase
      .from("blocker_updates")
      .insert({
        blocker_id: blockerId,
        author_id: user.id,
        body: trimmed,
      })
      .select("id")
      .single();

    if (insertError) {
      return {
        success: false,
        error: insertError.message || "Failed to post blocker update.",
      };
    }

    revalidatePath("/app/pod");
    revalidatePath("/work/pod-blockers");
    return { success: true, id: created.id, message: "Update posted." };
  } catch (err) {
    console.error("[postBlockerUpdate] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action: Learner confirms progress and closes their own blocker.
 * Satisfies `blockers_closed_check` (`learner_confirmed_at` & `closed_at`).
 */
export async function closeOwnBlocker(
  blockerId: string,
): Promise<BlockerActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const now = new Date().toISOString();
    const { data: updated, error: updateError } = await supabase
      .from("blockers")
      .update({
        status: "closed",
        learner_confirmed_at: now,
        closed_at: now,
      })
      .eq("id", blockerId)
      .select("id")
      .maybeSingle();

    if (updateError) {
      return {
        success: false,
        error: updateError.message || "Failed to close blocker.",
      };
    }

    if (!updated) {
      return {
        success: false,
        error:
          "Blocker not found or you do not have permission to close this blocker.",
      };
    }

    revalidatePath("/app/pod");
    revalidatePath("/work/pod-blockers");
    return {
      success: true,
      id: updated.id,
      message: "Blocker confirmed and closed.",
    };
  } catch (err) {
    console.error("[closeOwnBlocker] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}

/**
 * Server Action: Pod Mentor / Staff triages, resolves, or escalates a blocker.
 * Enforced by RLS (`private.can_staff_pod(pod_id)`) and `blockers_escalation_check`.
 */
export async function triageBlocker(
  input: TriageBlockerInput,
): Promise<BlockerActionResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Authentication required." };
    }

    const now = new Date().toISOString();
    const updatePayload: {
      status: "in_progress" | "resolved" | "escalated";
      owner_id: string;
      next_action?: string | null;
      escalation_owner_id?: string | null;
      escalated_at?: string | null;
    } = {
      status: input.status,
      owner_id: user.id,
    };

    if (input.nextAction !== undefined) {
      updatePayload.next_action = input.nextAction.trim() || null;
    }

    if (input.status === "escalated") {
      updatePayload.escalation_owner_id = user.id;
      updatePayload.escalated_at = now;
    }

    const { data: updated, error: updateError } = await supabase
      .from("blockers")
      .update(updatePayload)
      .eq("id", input.blockerId)
      .select("id")
      .maybeSingle();

    if (updateError) {
      return {
        success: false,
        error: updateError.message || "Failed to update blocker status.",
      };
    }

    if (!updated) {
      return {
        success: false,
        error:
          "Blocker not found or you do not have permission to triage this blocker.",
      };
    }

    if (input.note?.trim()) {
      const { error: noteError } = await supabase
        .from("blocker_updates")
        .insert({
          blocker_id: input.blockerId,
          author_id: user.id,
          body: input.note.trim().slice(0, 5000),
        });

      if (noteError) {
        return {
          success: false,
          error:
            noteError.message ||
            "Blocker status was updated, but failed to record your note.",
        };
      }
    }

    revalidatePath("/app/pod");
    revalidatePath("/work/pod-blockers");
    return {
      success: true,
      id: updated.id,
      message: `Blocker marked as ${input.status.replace("_", " ")}.`,
    };
  } catch (err) {
    console.error("[triageBlocker] Error:", err);
    return { success: false, error: "An unexpected error occurred." };
  }
}
