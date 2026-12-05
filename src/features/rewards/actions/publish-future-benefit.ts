"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRewardsAdmin } from "@/features/administration/utils/admin-authorization";
import {
  PublishFutureBenefitSchema,
  type PublishFutureBenefitInput,
} from "../types/benefits";

export interface PublishBenefitActionResult {
  success: boolean;
  itemId?: string;
  termsId?: string;
  error?: string;
}

export async function publishFutureBenefit(
  input: PublishFutureBenefitInput,
): Promise<PublishBenefitActionResult> {
  const parsed = PublishFutureBenefitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid publish parameters",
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
          "Unauthorized: only rewards custodians or finance leads can publish benefit offers.",
      };
    }

    const { data, error } = await supabase.rpc("publish_future_benefit", {
      p_item_id: parsed.data.itemId,
      p_offer_terms_id: parsed.data.offerTermsId,
    });

    if (error) {
      // Check for Decision D05 blockage
      if (error.message.includes("D05")) {
        return {
          success: false,
          error:
            "Publication blocked: Governance Decision D05 (Reward offer publication without terms) is unresolved. An approved policy version resolving D05 is required before offers can publish.",
        };
      }
      return { success: false, error: error.message };
    }

    revalidatePath("/rewards");
    const result = data as Record<string, unknown> | null;
    return {
      success: true,
      itemId: typeof result?.item_id === "string" ? result.item_id : undefined,
      termsId:
        typeof result?.terms_id === "string" ? result.terms_id : undefined,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to publish benefit offer";
    return { success: false, error: message };
  }
}
