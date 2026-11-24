"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  validateStartReattemptInput,
  type StartReattemptInput,
  type StartReattemptResult,
} from "../types/onboarding";

/**
 * Server Action for initializing a new diagnostic reattempt draft.
 * Calls atomic SECURITY DEFINER RPC public.start_diagnostic_reattempt(p_membership_id).
 *
 * Enforces:
 * - Caller authentication
 * - Student membership ownership
 * - Active/paused membership status
 * - Prior attempt assessed status (cannot reattempt while submitted/pending)
 * - Idempotent draft return if an active draft already exists (no duplicate drafts)
 * - Audit event logging: learning.diagnostic.reattempt_started
 */
export async function startDiagnosticReattempt(
  input: StartReattemptInput | string,
): Promise<StartReattemptResult> {
  try {
    const rawPayload =
      typeof input === "string" ? { membership_id: input } : input;
    const validation = validateStartReattemptInput(rawPayload);

    if (!validation.valid || !validation.data) {
      return {
        success: false,
        fieldErrors: validation.fieldErrors,
        error: "Invalid membership identifier.",
      };
    }

    const { membership_id } = validation.data;
    const supabase = await createClient();

    // 1. Authenticate caller
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        error: "You must be signed in to start a diagnostic reattempt.",
      };
    }

    // 2. Execute atomic SECURITY DEFINER RPC
    const { data, error: rpcError } = await supabase.rpc(
      "start_diagnostic_reattempt",
      {
        p_membership_id: membership_id,
      },
    );

    if (rpcError) {
      console.error("[START_DIAGNOSTIC_REATTEMPT_RPC_ERROR]", rpcError.message);
      return {
        success: false,
        error: rpcError.message || "Failed to start diagnostic reattempt.",
      };
    }

    const result = data as {
      success: boolean;
      attempt_id: string;
      attempt_number: number;
      status: "draft" | "submitted" | "assessed";
      is_new: boolean;
    };

    if (!result?.success) {
      return {
        success: false,
        error: "Failed to initialize diagnostic reattempt.",
      };
    }

    revalidatePath("/onboarding");

    return {
      success: true,
      data: {
        attempt_id: result.attempt_id,
        attempt_number: result.attempt_number,
        status: result.status,
        is_new: result.is_new,
      },
    };
  } catch (err) {
    console.error("[START_DIAGNOSTIC_REATTEMPT_UNEXPECTED]", err);
    return {
      success: false,
      error:
        "An unexpected error occurred while starting the diagnostic reattempt.",
    };
  }
}
