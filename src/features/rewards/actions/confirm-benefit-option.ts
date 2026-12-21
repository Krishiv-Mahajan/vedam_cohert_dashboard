"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const integer = z.number().int().positive().max(2147483647);
const option = z.strictObject({
  id: z.uuid(),
  itemId: z.uuid(),
  sku: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,64}$/),
  label: z.string().trim().min(1).max(200),
  price: integer,
  quantity: integer,
  notes: z.string().trim().min(3).max(2000),
});

export async function confirmBenefitOption(input: unknown) {
  const parsed = option.safeParse(input);
  if (!parsed.success)
    return {
      error: "Check the option, price, quantity and provider evidence.",
    };
  const value = parsed.data;
  try {
    const db = await createClient();
    const result = await db.rpc("confirm_additional_benefit_option", {
      p_id: value.id,
      p_item_id: value.itemId,
      p_sku: value.sku,
      p_label: value.label,
      p_price: value.price,
      p_quantity: value.quantity,
      p_notes: value.notes,
    });
    if (result.error?.code === "23505")
      return { error: "This SKU is already in use." };
    if (result.error?.code === "42501")
      return { error: "Rewards or finance access is required." };
    if (result.error)
      return {
        error:
          "The option could not be confirmed. Check the offer before retrying.",
      };
    revalidatePath("/rewards");
    return { saved: true };
  } catch {
    return {
      error:
        "The save could not be confirmed. Check the offer before retrying.",
    };
  }
}
