"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessPoliciesAdmin } from "../utils/admin-authorization";
import {
  validateSubmitPolicyForReviewInput,
  type PolicyActionResult,
  type SubmitPolicyForReviewInput,
} from "../types/policies";

/**
 * Server Action for submitting a draft policy version for governance review.
 *
 * Transitions status from 'draft' to 'in_review'.
 * Optionally records a submission note in policy_version_comments.
 */
export async function submitPolicyForReview(
  input: SubmitPolicyForReviewInput,
): Promise<PolicyActionResult> {
  const validation = validateSubmitPolicyForReviewInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid submission parameters.",
    };
  }

  const { versionId, notes } = validation.data;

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
          "Authentication required. Please sign in to submit this version.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessPoliciesAdmin(authResult)) {
      return {
        success: false,
        error:
          "Governance authority required to submit policy versions for review.",
      };
    }

    // Verify current status is draft
    const { data: currentVersion, error: fetchError } = await supabase
      .from("policy_versions")
      .select("id, status")
      .eq("id", versionId)
      .maybeSingle();

    if (fetchError || !currentVersion) {
      return {
        success: false,
        error: "Policy version not found.",
      };
    }

    if (currentVersion.status !== "draft") {
      return {
        success: false,
        error: `Only draft policy versions can be submitted for review (current status: ${currentVersion.status}).`,
      };
    }

    // Transition status to in_review
    const { error: updateError } = await supabase
      .from("policy_versions")
      .update({ status: "in_review" })
      .eq("id", versionId);

    if (updateError) {
      const msg = updateError.message || "";
      const code = updateError.code || "";

      if (code === "42501" || msg.includes("row-level security")) {
        return {
          success: false,
          error:
            "Governance authority required to submit policy versions for review.",
        };
      }

      return {
        success: false,
        error: "Failed to submit policy version for review.",
      };
    }

    // If notes provided, record submission note in comments
    if (notes && notes.trim().length > 0) {
      await supabase.from("policy_version_comments").insert({
        policy_version_id: versionId,
        author_id: user.id,
        body: `Submitted for review: ${notes.trim()}`,
      });
    }

    revalidatePath("/settings/policies", "layout");
    revalidatePath("/policies");

    return {
      success: true,
      versionId,
    };
  } catch {
    return {
      success: false,
      error: "An unexpected error occurred while submitting for review.",
    };
  }
}
