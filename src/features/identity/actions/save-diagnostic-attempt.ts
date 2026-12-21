"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateDiagnosticInput,
  type SaveDiagnosticInput,
  type SaveDiagnosticResult,
} from "../types/onboarding";

/**
 * Server Action for creating, updating, or submitting a student's diagnostic practical attempt.
 *
 * Enforces RLS and triggers:
 * - Operates under caller JWT with Row Level Security.
 * - Trigger private.guard_diagnostic_attempt() forbids learners from assessing their own attempts.
 * - Trigger private.guard_diagnostic_attempt() enforces immutability once submitted.
 * - Verifies caller owns the associated cohort_memberships record.
 */
export async function saveDiagnosticAttempt(
  input: SaveDiagnosticInput,
): Promise<SaveDiagnosticResult> {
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
        error: "You must be signed in to submit diagnostic evidence.",
      };
    }

    // 2. Validate input payload
    const validation = validateDiagnosticInput(input);
    if (!validation.valid || !validation.data) {
      return {
        success: false,
        fieldErrors: validation.fieldErrors,
        error: "Please correct the highlighted fields.",
      };
    }

    const {
      membership_id,
      attempt_id,
      git_evidence,
      code_evidence,
      debugging_evidence,
      submit,
    } = validation.data;

    // 3. Verify membership belongs to caller and is in active status
    const { data: member, error: memberError } = await supabase
      .from("cohort_memberships")
      .select("id, user_id, status")
      .eq("id", membership_id)
      .eq("user_id", user.id)
      .single();

    if (memberError || !member) {
      return {
        success: false,
        error:
          "Active cohort membership required to access the diagnostic practical.",
      };
    }

    if (member.status !== "active" && member.status !== "paused") {
      return {
        success: false,
        error: `Membership is ${member.status} and cannot submit diagnostics.`,
      };
    }

    // 4. Handle updating existing attempt
    if (attempt_id) {
      const { data: existing, error: fetchError } = await supabase
        .from("diagnostic_attempts")
        .select("id, membership_id, attempt_number, status")
        .eq("id", attempt_id)
        .eq("membership_id", membership_id)
        .single();

      if (fetchError || !existing) {
        return {
          success: false,
          error: "Diagnostic attempt not found.",
        };
      }

      if (existing.status !== "draft") {
        return {
          success: false,
          error:
            "This diagnostic attempt has already been submitted and cannot be modified.",
        };
      }

      const newStatus = submit ? "submitted" : "draft";
      const submittedAt = submit ? new Date().toISOString() : null;

      const { data: updated, error: updateError } = await supabase
        .from("diagnostic_attempts")
        .update({
          git_evidence,
          code_evidence,
          debugging_evidence,
          status: newStatus,
          submitted_at: submittedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .eq("membership_id", membership_id)
        .eq("status", "draft")
        .select("id, attempt_number, status, submitted_at")
        .single();

      if (updateError || !updated) {
        console.error("[SAVE_DIAGNOSTIC_UPDATE_ERROR]", updateError?.message);
        return {
          success: false,
          error: "Failed to update diagnostic attempt. Please try again.",
        };
      }

      revalidatePath("/onboarding");
      return {
        success: true,
        data: {
          id: updated.id,
          attempt_number: updated.attempt_number,
          status: updated.status,
          submitted_at: updated.submitted_at,
        },
      };
    }

    // 5. If attempt_id was not provided, check whether an active draft already exists
    // to prevent duplicate orphaned drafts from concurrent initial saves or page refreshes.
    const { data: existingDraft } = await supabase
      .from("diagnostic_attempts")
      .select("id, membership_id, attempt_number, status")
      .eq("membership_id", membership_id)
      .eq("status", "draft")
      .order("attempt_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingDraft) {
      const newStatus = submit ? "submitted" : "draft";
      const submittedAt = submit ? new Date().toISOString() : null;

      const { data: updated, error: updateError } = await supabase
        .from("diagnostic_attempts")
        .update({
          git_evidence,
          code_evidence,
          debugging_evidence,
          status: newStatus,
          submitted_at: submittedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingDraft.id)
        .eq("membership_id", membership_id)
        .eq("status", "draft")
        .select("id, attempt_number, status, submitted_at")
        .single();

      if (updateError || !updated) {
        console.error(
          "[SAVE_DIAGNOSTIC_UPDATE_DRAFT_ERROR]",
          updateError?.message,
        );
        return {
          success: false,
          error: "Failed to update diagnostic attempt. Please try again.",
        };
      }

      revalidatePath("/onboarding");
      return {
        success: true,
        data: {
          id: updated.id,
          attempt_number: updated.attempt_number,
          status: updated.status,
          submitted_at: updated.submitted_at,
        },
      };
    }

    // 6. Create new attempt: Determine next attempt number
    const { data: previousAttempts } = await supabase
      .from("diagnostic_attempts")
      .select("attempt_number, status")
      .eq("membership_id", membership_id)
      .order("attempt_number", { ascending: false })
      .limit(1);

    if (previousAttempts && previousAttempts.length > 0) {
      if (previousAttempts[0].status === "submitted") {
        return {
          success: false,
          error:
            "Cannot create a new diagnostic attempt while your previous attempt is under review.",
        };
      }
    }

    const nextAttemptNumber =
      previousAttempts && previousAttempts.length > 0
        ? previousAttempts[0].attempt_number + 1
        : 1;

    const newStatus = submit ? "submitted" : "draft";
    const submittedAt = submit ? new Date().toISOString() : null;

    const { data: inserted, error: insertError } = await supabase
      .from("diagnostic_attempts")
      .insert({
        membership_id,
        attempt_number: nextAttemptNumber,
        git_evidence,
        code_evidence,
        debugging_evidence,
        status: newStatus,
        submitted_at: submittedAt,
      })
      .select("id, attempt_number, status, submitted_at")
      .single();

    if (insertError || !inserted) {
      console.error("[SAVE_DIAGNOSTIC_INSERT_ERROR]", insertError?.message);
      return {
        success: false,
        error: "Failed to create diagnostic attempt. Please try again.",
      };
    }

    revalidatePath("/onboarding");
    return {
      success: true,
      data: {
        id: inserted.id,
        attempt_number: inserted.attempt_number,
        status: inserted.status,
        submitted_at: inserted.submitted_at,
      },
    };
  } catch (err) {
    console.error("[SAVE_DIAGNOSTIC_UNEXPECTED]", err);
    return {
      success: false,
      error:
        "An unexpected server error occurred while saving diagnostic attempt.",
    };
  }
}
