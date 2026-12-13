"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRewardsAdmin } from "@/features/administration/utils/admin-authorization";
import {
  ConfirmFutureBenefitSchema,
  type ConfirmFutureBenefitInput,
} from "../types/benefits";

export interface ConfirmBenefitActionResult {
  success: boolean;
  allotmentQty?: number;
  availableQty?: number;
  error?: string;
}

export async function confirmFutureBenefit(
  input: ConfirmFutureBenefitInput,
): Promise<ConfirmBenefitActionResult> {
  const parsed = ConfirmFutureBenefitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid confirmation input",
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
          "Unauthorized: only rewards custodians or finance leads can confirm provider benefits.",
      };
    }

    const { data, error } = await supabase.rpc("confirm_future_benefit", {
      p_item_id: parsed.data.itemId,
      p_variant_id: parsed.data.variantId,
      p_allotment_qty: parsed.data.allotmentQty,
      p_notes: parsed.data.notes,
    });

    if (error) {
      if (error.code === "42501")
        return {
          success: false,
          error: "Rewards or finance access is required.",
        };
      return {
        success: false,
        error:
          "Provider confirmation could not be saved. Review the current benefit and its inputs.",
      };
    }

    revalidatePath("/rewards");
    const result = data as Record<string, unknown> | null;
    return {
      success: true,
      allotmentQty:
        typeof result?.allotment_qty === "number"
          ? result.allotment_qty
          : undefined,
      availableQty:
        typeof result?.available_qty === "number"
          ? result.available_qty
          : undefined,
    };
  } catch {
    return {
      success: false,
      error:
        "Provider confirmation could not be confirmed. Refresh before retrying.",
    };
  }
}
