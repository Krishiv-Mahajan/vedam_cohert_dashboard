"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const optionalNote = z
  .string()
  .trim()
  .max(10000, "Notes must be 10,000 characters or fewer.")
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null));

const fileContributionClaimSchema = z.object({
  pullRequestId: z.uuid("Invalid pull request identifier."),
  issueContext: optionalNote,
  testNotes: optionalNote,
  attributionNotes: optionalNote,
});

export interface FileContributionClaimResult {
  ok: boolean;
  claimId?: string;
  status?: "tracking" | "submitted";
  message?: string;
}

/**
 * Files a contribution claim for a recorded pull request (F12 / F13).
 *
 * Security & PRD invariants:
 * - Resolves the caller and their active cohort membership server-side.
 * - Merged pull requests enter as `submitted`; open pull requests enter as
 *   `tracking` (unmerged/closed PRs cannot be submitted for verification).
 * - Database triggers validate GitHub authorship and initialize audit/author rows.
 */
export async function fileContributionClaimAction(
  input: unknown,
): Promise<FileContributionClaimResult> {
  const parsed = fileContributionClaimSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid claim details.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        ok: false,
        message: "You must be signed in to file a contribution claim.",
      };
    }

    const { data: memberships, error: membershipError } = await supabase
      .from("cohort_memberships")
      .select("id, cohort_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("joined_at", { ascending: false })
      .limit(1);

    if (membershipError) {
      return {
        ok: false,
        message: "Could not verify your active cohort membership.",
      };
    }

    const membership = memberships?.[0];
    if (!membership) {
      return {
        ok: false,
        message: "An active cohort membership is required to file a claim.",
      };
    }

    const { data: pr, error: prError } = await supabase
      .from("pull_requests")
      .select("id, state")
      .eq("id", parsed.data.pullRequestId)
      .maybeSingle();

    if (prError || !pr) {
      return {
        ok: false,
        message: "Pull request could not be found.",
      };
    }

    if (pr.state === "closed") {
      return {
        ok: false,
        message: "Closed pull requests that were not merged cannot be claimed.",
      };
    }

    const targetStatus: "tracking" | "submitted" =
      pr.state === "merged" ? "submitted" : "tracking";
    const claimId = crypto.randomUUID();

    // Omit .select() so PostgREST executes INSERT without RETURNING; the SELECT
    // RLS policy checks contribution_claim_authors, which is populated in the
    // AFTER INSERT trigger.
    const { error: insertError } = await supabase
      .from("contribution_claims")
      .insert({
        id: claimId,
        pull_request_id: pr.id,
        claimant_membership_id: membership.id,
        cohort_id: membership.cohort_id,
        status: targetStatus,
        issue_context: parsed.data.issueContext,
        test_notes: parsed.data.testNotes,
        attribution_notes: parsed.data.attributionNotes,
      });

    if (insertError) {
      if (insertError.code === "23505") {
        return {
          ok: false,
          message: "A claim has already been filed for this pull request.",
        };
      }
      return {
        ok: false,
        message:
          insertError.message ??
          "Could not file your contribution claim. Please try again.",
      };
    }

    revalidatePath("/app/contributions");
    revalidatePath("/work/contributions");

    return {
      ok: true,
      claimId,
      status: targetStatus,
    };
  } catch {
    return {
      ok: false,
      message: "Unexpected error while filing contribution claim.",
    };
  }
}
