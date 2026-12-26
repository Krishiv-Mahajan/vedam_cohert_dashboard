"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const text = z.string().trim().min(1).max(2000);
const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("draft"),
    id: z.uuid(),
    itemId: z.uuid(),
    holdHours: z.number().int().min(1).max(596523),
    collection: text,
    cancellation: text,
    exchange: text,
  }),
  z.strictObject({
    action: z.literal("approve"),
    id: z.uuid(),
    expected: z.strictObject({
      item_id: z.uuid(),
      version: z.number().int().positive(),
      hold: z.string().min(1).max(128),
      collection: text,
      cancellation: text,
      exchange: text,
    }),
  }),
]);

export async function saveBenefitOfferTerms(input: unknown) {
  const parsed = command.safeParse(input);
  if (!parsed.success)
    return { error: "Review the offer terms before saving." };
  const value = parsed.data;

  try {
    const db = await createClient();
    const result =
      value.action === "draft"
        ? await db.rpc("draft_benefit_offer_terms", {
            p_id: value.id,
            p_item_id: value.itemId,
            p_hold_hours: value.holdHours,
            p_collection: value.collection,
            p_cancellation: value.cancellation,
            p_exchange: value.exchange,
          })
        : await db.rpc("approve_benefit_offer_terms", {
            p_id: value.id,
            p_expected: value.expected,
          });
    if (result.error?.code === "42501") {
      if (value.action === "draft") {
        return {
          error:
            "Your role cannot draft benefit offer terms. Requires rewards_custodian, finance_lead, platform_admin, or governance.",
        };
      }
      if (result.error.message?.includes("independent reviewer")) {
        return {
          error: "Approval requires a different reviewer from the drafter.",
        };
      }
      return {
        error:
          "Your role cannot approve benefit offer terms. Requires governance, finance_lead, or platform_admin.",
      };
    }
    if (result.error?.code === "P3701")
      return {
        error:
          "The terms or the benefit changed. Refresh and review before continuing.",
      };
    if (result.error)
      return {
        error:
          "The terms could not be saved. Refresh to check before retrying.",
      };
    revalidatePath("/rewards");
    return { saved: true };
  } catch {
    return {
      error:
        "The save could not be confirmed. Refresh to check before retrying.",
    };
  }
}
