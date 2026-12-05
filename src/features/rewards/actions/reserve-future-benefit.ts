"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canReserveRewards } from "@/features/administration/utils/admin-authorization";
import {
  ReserveBenefitSchema,
  type ReserveBenefitInput,
} from "../types/benefits";

export interface ReserveBenefitActionResult {
  success: boolean;
  reservationId?: string;
  error?: string;
}

export async function reserveFutureBenefit(
  input: ReserveBenefitInput,
): Promise<ReserveBenefitActionResult> {
  const parsed = ReserveBenefitSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Invalid reservation input",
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
    if (!canReserveRewards(authResult)) {
      return {
        success: false,
        error:
          "Unauthorized: only active or graduated cohort members can reserve rewards.",
      };
    }

    const { data, error } = await supabase.rpc("reserve_reward", {
      p_variant_id: parsed.data.variantId,
      p_request_id: parsed.data.requestId,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/rewards");
    return {
      success: true,
      reservationId: data as string,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to reserve benefit pass";
    return { success: false, error: message };
  }
}
