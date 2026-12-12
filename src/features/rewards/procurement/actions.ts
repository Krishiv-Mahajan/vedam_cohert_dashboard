"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

const command = z.strictObject({
  kind: z.enum(["budget", "quote"]),
  id: z.uuid(),
  parent: z.uuid().nullable(),
  expected: z.number().int().nonnegative().lt(2147483647),
  action: z.enum(["save", "submit", "apply"]),
  fields: z.record(z.string(), z.json()),
});

export async function saveProcurement(input: unknown) {
  const parsed = command.safeParse(input);
  if (!parsed.success) return { error: "Review the proposal fields." };
  const value = parsed.data;
  const db = await createClient();
  const {
    data: { user },
    error,
  } = await db.auth.getUser();
  if (!user || error) return { error: "Sign in again before saving." };
  const result = await db.rpc("save_procurement_proposal", {
    p_kind: value.kind,
    p_id: value.id,
    p_parent: value.parent,
    p_expected: value.expected,
    p_action: value.action,
    p_fields: value.fields as Json,
  });
  if (result.error) {
    const code = result.error.code;
    if (code === "42501")
      return { error: "You do not have finance access for this proposal." };
    if (code === "P7001")
      return {
        error:
          "The proposal changed or is unavailable. Refresh before continuing.",
      };
    if (code === "P7002")
      return {
        error:
          "The approval does not match the current proposal. Review the linked request.",
      };
    if (
      code === "22023" ||
      code === "22P02" ||
      code === "22003" ||
      code === "23503"
    )
      return {
        error: "Check the budget scope, currency, quantities and amounts.",
      };
    console.error("[PROCUREMENT_SAVE_FAILED]", {
      code: /^[A-Z0-9]{5}$/.test(code) ? code : "unknown",
    });
    return {
      error:
        "The save could not be confirmed. Refresh and check the record before retrying.",
    };
  }
  revalidatePath("/rewards/procurement", "layout");
  return { id: result.data };
}
