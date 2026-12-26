"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { LearningReviewDecision } from "../types/submissions";

export interface SubmitMentorReviewInput {
  submissionVersionId: string;
  expectedVersionNumber: number;
  decision: LearningReviewDecision;
  feedback: string;
}

export async function submitMentorReview(
  input: SubmitMentorReviewInput,
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required" };
    }

    if (!input.feedback || input.feedback.trim().length === 0) {
      return {
        success: false,
        error: "Actionable feedback comment is required.",
      };
    }

    // 1. Concurrency Check: Verify the submission version is still 'submitted'
    // and matches the expected version number
    const { data: versionRow, error: verErr } = await supabase
      .from("learning_submission_versions")
      .select(
        `
        id,
        version_number,
        status,
        submission_id,
        learning_submissions!inner (
          id,
          status,
          current_version_number,
          mission_id
        )
      `,
      )
      .eq("id", input.submissionVersionId)
      .single();

    if (verErr || !versionRow) {
      return { success: false, error: "Submission version not found." };
    }

    const sub = versionRow.learning_submissions;
    if (
      versionRow.status !== "submitted" ||
      sub.status !== "submitted" ||
      sub.current_version_number !== versionRow.version_number
    ) {
      return {
        success: false,
        error: `Stale review: version ${versionRow.version_number} is no longer awaiting review. A newer version or decision has already been processed.`,
      };
    }

    if (versionRow.version_number !== input.expectedVersionNumber) {
      return {
        success: false,
        error: `Concurrency conflict: expected version ${input.expectedVersionNumber} but found version ${versionRow.version_number}.`,
      };
    }

    // 2. Insert into public.learning_reviews
    // DB Trigger private.apply_learning_review() validates supervisor role, rejects self-review,
    // updates submission status to accepted or changes_requested, and writes zero XP/VC.
    const { error: insertErr } = await supabase
      .from("learning_reviews")
      .insert({
        submission_version_id: input.submissionVersionId,
        reviewer_id: user.id,
        decision: input.decision,
        feedback: input.feedback.trim(),
      });

    if (insertErr) {
      console.error("[submitMentorReview DB Error]", insertErr);
      return { success: false, error: insertErr.message };
    }

    revalidatePath("/work/reviews");
    revalidatePath(`/app/missions/${sub.mission_id}`);
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return { success: false, error: message };
  }
}
