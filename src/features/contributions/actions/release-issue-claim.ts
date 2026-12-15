"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  flattenZodErrors,
  mapContributionDbError,
  releaseIssueClaimInputSchema,
  type ActionResult,
  type ReleaseIssueClaimInput,
} from "../types/issues";

export interface ReleaseIssueClaimResultData {
  claimId: string;
  status: "released" | "completed";
  endedAt: string | null;
}

/**
 * Transitions the authenticated learner's own active issue claim to 'released'
 * or 'completed' (F11 / S08).
 *
 * Security invariants:
 * - Enforced under authenticated RLS policy "issue claims: members release own claims".
 * - Does not supply ended_at; private.guard_issue_claim_update() stamps ended_at
 *   server-side and rejects any attempt to mutate immutable identity/timing fields.
 */
export async function releaseIssueClaimAction(
  input: ReleaseIssueClaimInput,
): Promise<ActionResult<ReleaseIssueClaimResultData>> {
  const parsed = releaseIssueClaimInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "validation_error",
      message: parsed.error.issues[0]?.message ?? "Invalid claim update input.",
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
        message: "You must be signed in to update your issue claim.",
      };
    }

    const updatePayload: {
      status: "released" | "completed";
      note?: string | null;
    } = {
      status: parsed.data.status,
    };
    if (parsed.data.note !== undefined) {
      updatePayload.note = parsed.data.note;
    }

    const { data, error: updateError } = await supabase
      .from("issue_claims")
      .update(updatePayload)
      .eq("id", parsed.data.claimId)
      .eq("status", "active")
      .select("id, status, ended_at")
      .maybeSingle();

    if (updateError) {
      const mapped = mapContributionDbError(updateError);
      return { ok: false, ...mapped };
    }

    if (!data) {
      return {
        ok: false,
        code: "forbidden",
        message:
          "Active claim not found or you are not authorized to update it.",
      };
    }

    revalidatePath("/app/issues");
    revalidatePath("/work/repositories");

    return {
      ok: true,
      data: {
        claimId: data.id,
        status: parsed.data.status,
        endedAt: data.ended_at,
      },
    };
  } catch {
    return {
      ok: false,
      code: "internal_error",
      message: "An unexpected error occurred while updating your claim.",
    };
  }
}
