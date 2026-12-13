"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessRewardsAdmin } from "@/features/administration/utils/admin-authorization";
import {
  BenefitPublicationSchema,
  type BenefitPublicationInput,
} from "../types/benefits";

export interface PublishBenefitActionResult {
  success: boolean;
  itemId?: string;
  termsId?: string;
  error?: string;
}

export async function publishFutureBenefit(
  input: BenefitPublicationInput,
): Promise<PublishBenefitActionResult> {
  const parsed = BenefitPublicationSchema.safeParse(input);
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

    const selection = parsed.data;
    const { data, error } =
      "previousTermsId" in selection
        ? await supabase.rpc("rollover_future_benefit_terms", {
            p_item_id: selection.itemId,
            p_previous_terms_id: selection.previousTermsId,
            p_offer_terms_id: selection.offerTermsId,
          })
        : await supabase.rpc("publish_future_benefit", {
            p_item_id: selection.itemId,
            p_offer_terms_id: selection.offerTermsId,
            p_expected_options: selection.expectedOptions,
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
      if (error.code === "P3701" || error.code === "55P03")
        return {
          success: false,
          error:
            "The offer or its terms changed. Refresh and review before applying.",
        };
      return {
        success: false,
        error:
          "Publication requires confirmed options and approved offer terms.",
      };
    }

    revalidatePath("/rewards");
    revalidatePath("/rewards/catalogue");
    const result = data as Record<string, unknown> | null;
    return {
      success: true,
      itemId: typeof result?.item_id === "string" ? result.item_id : undefined,
      termsId:
        typeof result?.terms_id === "string" ? result.terms_id : undefined,
    };
  } catch {
    return {
      success: false,
      error:
        "The publication could not be confirmed. Refresh to check the offer.",
    };
  }
}
