import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { inventoryAccess } from "../utils/inventory";
import { reconciliationInput } from "../types/reconciliation";
import type { InventoryResult } from "../types/inventory";
export async function submitReconciliation(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<InventoryResult> {
  const parsed = reconciliationInput.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message:
        "Review the quantities, reason and explicit independent confirmation.",
    };
  const value = parsed.data;
  try {
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error || !user)
      return { ok: false, message: "Sign in again before continuing." };
    const access = inventoryAccess(await getUserAuthorization(db, user.id));
    if (
      !access.manage ||
      ((value.op === "count" || value.op === "adjustment") && !access.receive)
    )
      return {
        ok: false,
        message: "A current global inventory capability is required.",
      };
    const result = await (async () => {
      switch (value.op) {
        case "count":
          return db.rpc("record_stock_count", {
            p_request_id: value.requestId,
            p_variant_id: value.variantId,
            p_observed: value.observed,
            p_reason: value.notes,
            p_expected_snapshot: value.expectedSnapshot,
            p_supersedes_id: value.supersedesId,
          });
        case "adjustment":
          return db.rpc("request_stock_adjustment", {
            p_request_id: value.requestId,
            p_variant_id: value.variantId,
            p_kind: value.kind,
            p_quantity: value.quantity,
            p_reason: value.notes,
            p_expected_snapshot: value.expectedSnapshot,
            p_count_id: value.countId,
          });
        case "stock_check":
          return db.rpc("decide_stock_adjustment", {
            p_adjustment_id: value.adjustmentId,
            p_approve: value.confirm,
            p_notes: value.notes,
          });
        case "count_check":
          return db.rpc("reconcile_stock_count", {
            p_count_id: value.countId,
            p_notes: value.notes,
          });
      }
    })();
    if (!result.error) {
      if (value.op === "stock_check" || value.op === "count_check")
        return { ok: true };
      if (z.uuid().safeParse(result.data).success)
        return { ok: true, variantId: value.variantId };
    }
    const code = result.error?.code;
    console.error("[STOCK_RECONCILIATION_FAILED]", {
      op: value.op,
      code:
        code && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(code) ? code : "unknown",
    });
    const messages: Record<string, string> = {
      "42501":
        "A current independent checker is required; requesters and count authors must recuse.",
      "22023": "Review the physical count, adjustment quantity and reason.",
      P6001:
        "The record changed or is already checked. Refresh before continuing.",
      P6002:
        "Stock or the physical count changed. Refresh, recount if needed, and request fresh approval for changed details.",
      P6003:
        "This request ID belongs to different details. Recover the original record or begin a new request.",
      P6004:
        "The exact stock exception must be independently approved in the approvals desk before stock can change.",
      P6005:
        "The discrepancy is unresolved or the adjustment would consume held or unavailable units. Reconcile counts and explicitly release affected holds where required.",
      P6006:
        "Inventory is suspended for count reconciliation. Existing holds remain active until an explicit release.",
    };
    return {
      ok: false,
      message:
        messages[code ?? ""] ??
        "The result could not be verified. Check history or retry the same request with unchanged details.",
    };
  } catch {
    return {
      ok: false,
      message:
        "Connection interrupted. Check history or retry the same request with unchanged details.",
    };
  }
}
