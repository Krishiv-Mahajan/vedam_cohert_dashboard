import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { inventoryAccess } from "../utils/inventory";
import { inventoryInput, type InventoryResult } from "../types/inventory";
export async function submitInventory(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<InventoryResult> {
  const parsed = inventoryInput.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: "Review the fields and explicitly confirm the decision.",
    };
  const v = parsed.data;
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
      ((v.op === "delivery" || v.op === "check") && !access.receive) ||
      (v.op === "approve_terms" && !access.approveTerms)
    )
      return {
        ok: false,
        message: "A current global inventory capability is required.",
      };
    const result = await (async () => {
      switch (v.op) {
        case "new_item":
          return db.rpc("create_inventory_draft", {
            p_request_id: v.requestId,
            p_sku: v.sku,
            p_label: v.label,
            p_name: v.name,
            p_description: v.description,
            p_vc_price: v.price,
          });
        case "add_variant":
          return db.rpc("create_inventory_draft", {
            p_request_id: v.requestId,
            p_item_id: v.itemId,
            p_sku: v.sku,
            p_label: v.label,
            p_vc_price: v.price,
          });
        case "plan":
          return db.rpc("record_inventory_plan", {
            p_request_id: v.requestId,
            p_variant_id: v.variantId,
            p_quantity: v.quantity,
            p_unit_cost: v.unitCost,
            p_notes: v.notes,
          });
        case "delivery":
          return db.rpc("record_inventory_delivery", {
            p_request_id: v.requestId,
            p_variant_id: v.variantId,
            p_delivered: v.delivered,
            p_accepted: v.accepted,
            p_damaged: v.damaged,
            p_inspection_notes: v.notes,
          });
        case "price":
          return db.rpc("price_inventory_variant", {
            p_variant_id: v.variantId,
            p_vc_price: v.price,
          });
        case "publish":
          return db.rpc("publish_received_merchandise", {
            p_variant_id: v.variantId,
            p_terms_id: v.termsId,
            p_expected_vc_price: v.expectedPrice,
          });
        case "rollover_terms":
          return db.rpc("rollover_merchandise_terms", {
            p_item_id: v.itemId,
            p_previous_terms_id: v.previousTermsId,
            p_terms_id: v.termsId,
          });
        case "check":
          return db.rpc("confirm_inventory_receipt", {
            p_receipt_id: v.receiptId,
            p_confirm: v.confirm,
            p_notes: v.notes,
          });
        case "draft_terms":
          return db.rpc("draft_offer_terms", {
            p_id: v.termsId,
            p_hold_hours: v.holdHours,
            p_collection: v.collection,
            p_cancellation: v.cancellation,
            p_exchange: v.exchange,
          });
        case "approve_terms":
          return db.rpc("approve_offer_terms", {
            p_terms_id: v.termsId,
          });
      }
    })();
    if (!result.error) {
      if (v.op === "new_item" || v.op === "add_variant") {
        const data = z
          .object({ variant_id: z.uuid(), item_id: z.uuid() })
          .safeParse(result.data);
        if (data.success) return { ok: true, variantId: data.data.variant_id };
      } else if (v.op === "plan" || v.op === "delivery") {
        if (z.uuid().safeParse(result.data).success)
          return { ok: true, variantId: v.variantId };
      } else
        return {
          ok: true,
          ...("variantId" in v ? { variantId: v.variantId } : {}),
        };
    }
    const code = result.error?.code;
    console.error("[INVENTORY_COMMAND_FAILED]", {
      op: v.op,
      code:
        code && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(code) ? code : "unknown",
    });
    const messages: Record<string, string> = {
      P6006:
        "This stock is suspended for physical-count reconciliation. Resolve the count before publication.",
      P5001:
        "This record changed or is no longer available. Refresh and review it.",
      P5002:
        "This request ID already belongs to different details. Recover the original record or begin a new request.",
      P5003:
        "Publication requires approved terms, resolved policy, a positive VC price and independently checked accepted stock.",
      P5004:
        "The VC price changed during review. Refresh and confirm the current price.",
      P0001:
        "The required inventory capability or programme policy is unavailable.",
      "42501":
        "This action is unavailable to your account. A receiver cannot check their own delivery.",
      "23505": "This SKU is already in use. Choose a unique SKU.",
      "22023": "Review the quantities, price and notes.",
      "22003": "The stock counter capacity would be exceeded.",
    };
    return {
      ok: false,
      message:
        messages[code ?? ""] ??
        "The result could not be verified. Check the history or retry the same request with unchanged details.",
    };
  } catch {
    return {
      ok: false,
      message:
        "Connection interrupted. Check history or retry the same request with unchanged details.",
    };
  }
}
