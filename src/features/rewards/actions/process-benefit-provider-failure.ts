"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRewardsAdmin } from "@/features/administration/utils/admin-authorization";
import {
  ProviderFailureRefundSchema,
  type ProviderFailureRefundInput,
} from "../types/benefits";

export interface ProviderFailureActionResult {
  success: boolean;
  outcome?: string;
  refundTransactionId?: string;
  error?: string;
}

export async function processBenefitProviderFailure(
  input: ProviderFailureRefundInput,
): Promise<ProviderFailureActionResult> {
  const parsed = ProviderFailureRefundSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid refund parameters",
    };
  }

  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required" };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessRewardsAdmin(authResult)) {
      return {
        success: false,
        error:
          "Unauthorized: only rewards custodians or finance leads can process provider failure refunds.",
      };
    }

    const { data, error } = await supabase.rpc(
      "process_benefit_provider_failure",
      {
        p_reservation_id: parsed.data.reservationId,
        p_reason: parsed.data.reason,
      },
    );

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/rewards");
    const result = data as Record<string, unknown> | null;
    return {
      success: true,
      outcome: typeof result?.outcome === "string" ? result.outcome : undefined,
      refundTransactionId:
        typeof result?.refund_transaction_id === "string"
          ? result.refund_transaction_id
          : undefined,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to process provider failure refund";
    return { success: false, error: message };
  }
}
