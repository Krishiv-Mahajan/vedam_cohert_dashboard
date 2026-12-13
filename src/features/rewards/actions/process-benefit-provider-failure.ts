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
        p_expected_status: parsed.data.expectedStatus,
        p_scope: parsed.data.scope ?? "reservation",
      },
    );

    if (error) {
      if (error.code === "42501")
        return {
          success: false,
          error:
            "This action requires the appropriate independent rewards or finance role.",
        };
      if (error.code === "P3701")
        return {
          success: false,
          error:
            "The reservation changed or a provider failure was already recorded. Refresh to review the current status.",
        };
      return {
        success: false,
        error:
          "The benefit reservation could not be reconciled. Refresh to check its status.",
      };
    }

    try {
      for (const route of [
        "/rewards",
        "/rewards/catalogue",
        "/rewards/wallet",
        "/rewards/reservations",
        "/rewards/fulfillment",
      ])
        revalidatePath(route);
    } catch {
      console.error("[BENEFIT_FAILURE_REVALIDATE_FAILED]");
    }
    const result = data as Record<string, unknown> | null;
    return {
      success: true,
      outcome: typeof result?.outcome === "string" ? result.outcome : undefined,
      refundTransactionId:
        typeof result?.refund_transaction_id === "string"
          ? result.refund_transaction_id
          : undefined,
    };
  } catch {
    return {
      success: false,
      error:
        "Reconciliation could not be confirmed. Check the reservation before retrying.",
    };
  }
}
