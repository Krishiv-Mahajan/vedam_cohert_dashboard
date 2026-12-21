"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRewardsAdmin } from "@/features/administration/utils/admin-authorization";
import {
  ProposeFutureBenefitSchema,
  type ProposeFutureBenefitInput,
} from "../types/benefits";

export interface ProposeBenefitActionResult {
  success: boolean;
  itemId?: string;
  variantId?: string;
  error?: string;
}

export async function proposeFutureBenefit(
  input: ProposeFutureBenefitInput,
): Promise<ProposeBenefitActionResult> {
  const parsed = ProposeFutureBenefitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid benefit input",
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
          "Unauthorized: only rewards custodians or finance leads can propose future benefits.",
      };
    }

    const { data, error } = await supabase.rpc("propose_future_benefit", {
      p_name: parsed.data.name,
      p_description: parsed.data.description || "",
      p_sku: parsed.data.sku,
      p_label: parsed.data.label,
      p_vc_price: parsed.data.vcPrice,
      p_notes: parsed.data.notes || undefined,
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
          "The benefit proposal could not be saved. Review the current benefit and its inputs.",
      };
    }

    revalidatePath("/rewards");
    const result = data as Record<string, unknown> | null;
    return {
      success: true,
      itemId: typeof result?.item_id === "string" ? result.item_id : undefined,
      variantId:
        typeof result?.variant_id === "string" ? result.variant_id : undefined,
    };
  } catch {
    return {
      success: false,
      error:
        "The benefit proposal could not be confirmed. Refresh before retrying.",
    };
  }
}
