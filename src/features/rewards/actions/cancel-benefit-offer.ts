"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const inputSchema = z.object({
  itemId: z.uuid(),
  reason: z.string().trim().min(5).max(982),
});

export async function cancelBenefitOffer(_previous: string, form: FormData) {
  const input = inputSchema.safeParse(Object.fromEntries(form));
  if (!input.success) {
    return "Enter a cancellation reason between 5 and 982 characters.";
  }

  const db = await createClient();
  const {
    data: { user },
    error: authError,
  } = await db.auth.getUser();
  if (authError || !user) {
    return "Sign in again to cancel this offer.";
  }

  const { error } = await db.rpc("cancel_benefit_offer", {
    p_item_id: input.data.itemId,
    p_reason: input.data.reason,
  });
  if (error?.code === "42501") {
    return "Only authorized Rewards or Finance staff can cancel an offer.";
  }
  if (error?.code === "P0002" || error?.code === "P3701") {
    return "This offer is unavailable for cancellation. Refresh to check its status.";
  }
  if (error) {
    return "Cancellation could not be confirmed. Refresh to check the offer status.";
  }

  for (const route of [
    "/rewards",
    "/rewards/catalogue",
    "/rewards/reservations",
    "/rewards/fulfillment",
  ]) {
    revalidatePath(route);
  }
  return "";
}
