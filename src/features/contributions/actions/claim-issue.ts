"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  claimIssueInputSchema,
  flattenZodErrors,
  mapContributionDbError,
  type ActionResult,
  type ClaimIssueInput,
} from "../types/issues";

export interface ClaimIssueResultData {
  claimId: string;
}

/**
 * Records a learner's local work intent on an open curated issue (F11 / S08).
 *
 * Security invariants:
 * - Authenticates caller via server-side Supabase user JWT.
 * - Resolves the caller's active cohort membership strictly server-side
 *   (never accepts membershipId from the browser).
 * - Delegates atomic validation, stale-claim expiration, policy lookup, and
 *   archived/deleted repository checks to public.claim_issue().
 */
export async function claimIssueAction(
  input: ClaimIssueInput,
): Promise<ActionResult<ClaimIssueResultData>> {
  const parsed = claimIssueInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "validation_error",
      message: parsed.error.issues[0]?.message ?? "Invalid claim input.",
      fieldErrors: flattenZodErrors(parsed.error),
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
        code: "unauthorized",
        message: "You must be signed in to claim an issue.",
      };
    }

    // Resolve the authenticated caller's active cohort membership server-side
    const { data: memberships, error: membershipError } = await supabase
      .from("cohort_memberships")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("joined_at", { ascending: false })
      .limit(1);

    if (membershipError) {
      const mapped = mapContributionDbError(membershipError);
      return { ok: false, ...mapped };
    }

    const activeMembershipId = memberships?.[0]?.id;
    if (!activeMembershipId) {
      return {
        ok: false,
        code: "forbidden",
        message:
          "Only active cohort members can record a local claim on an issue.",
      };
    }

    const { data: completedClaim, error: completedError } = await supabase
      .from("issue_claims")
      .select("id")
      .eq("issue_id", parsed.data.issueId)
      .eq("status", "completed")
      .limit(1)
      .maybeSingle();

    if (completedError) {
      const mapped = mapContributionDbError(completedError);
      return { ok: false, ...mapped };
    }

    if (completedClaim) {
      return {
        ok: false,
        code: "conflict",
        message: "Work on this issue has already been marked completed.",
      };
    }

    const { data: claimId, error: rpcError } = await supabase.rpc(
      "claim_issue",
      {
        p_issue_id: parsed.data.issueId,
        p_membership_id: activeMembershipId,
        p_note: parsed.data.note ?? undefined,
      },
    );

    if (rpcError || !claimId) {
      const mapped = mapContributionDbError(
        rpcError ?? { message: "Claim RPC returned no identifier" },
      );
      return { ok: false, ...mapped };
    }

    revalidatePath("/app/issues");
    revalidatePath("/work/repositories");

    return {
      ok: true,
      data: { claimId },
    };
  } catch {
    return {
      ok: false,
      code: "internal_error",
      message: "An unexpected error occurred while recording your claim.",
    };
  }
}
