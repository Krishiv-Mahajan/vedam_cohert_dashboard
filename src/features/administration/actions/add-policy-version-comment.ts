"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessPoliciesAdmin } from "../utils/admin-authorization";
import {
  validateAddPolicyVersionCommentInput,
  type AddPolicyVersionCommentInput,
  type PolicyActionResult,
} from "../types/policies";

/**
 * Server Action for appending an audit or discussion comment to a policy version.
 *
 * Enforces PostgreSQL authority:
 * - Comments are strictly append-only (guarded by private.forbid_change()).
 * - RLS enforces governance role requirement and matches author_id to auth.uid().
 */
export async function addPolicyVersionComment(
  input: AddPolicyVersionCommentInput,
): Promise<PolicyActionResult> {
  const validation = validateAddPolicyVersionCommentInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid comment parameters.",
    };
  }

  const { versionId, body } = validation.data;

  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "Authentication required. Please sign in to comment.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessPoliciesAdmin(authResult)) {
      return {
        success: false,
        error: "Governance authority required to comment on policy versions.",
      };
    }

    const { data, error: insertError } = await supabase
      .from("policy_version_comments")
      .insert({
        policy_version_id: versionId,
        author_id: user.id,
        body,
      })
      .select("id")
      .single();

    if (insertError) {
      const msg = insertError.message || "";
      const code = insertError.code || "";

      if (code === "42501" || msg.includes("row-level security")) {
        return {
          success: false,
          error: "Governance authority required to comment on policy versions.",
        };
      }

      if (code === "23503") {
        return {
          success: false,
          error: "Policy version not found.",
        };
      }

      return {
        success: false,
        error: "Failed to record comment. Please try again.",
      };
    }

    revalidatePath("/settings/policies", "layout");

    return {
      success: true,
      commentId: data.id,
      versionId,
    };
  } catch {
    return {
      success: false,
      error: "An unexpected error occurred while adding the comment.",
    };
  }
}
