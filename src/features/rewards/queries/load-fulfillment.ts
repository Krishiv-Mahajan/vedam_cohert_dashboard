import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessRewards } from "@/features/administration/utils/admin-authorization";
import { catalogueCursor } from "../types/catalogue";
import { cataloguePage } from "../utils/catalogue";
import {
  fulfillmentQuerySchema,
  memberLifecycleQuerySchema,
  type LifecycleDetail,
  type LifecycleRecord,
  type LifecycleFailure,
  type LifecycleDetailResult,
  type FulfillmentResult,
} from "../types/fulfillment";
import {
  canOperateFulfillment,
  lifecycleDiagnostic,
} from "../utils/fulfillment";
const fields =
  "id,request_id,variant_id,vc_price,terms_snapshot,status,expires_at,created_at,closed_at,close_reason,ready_at,substitute_variant_id,substitute_agreed_at,substitute_consent_version,fulfilled_variant_id,fulfilled_at,member_acknowledged_at" as const;
const variantFields =
  "id,item_id,sku,label,status,available_qty,reconciliation_blocked,created_at" as const;
const failed = (operation: string, error?: unknown): LifecycleFailure => {
  lifecycleDiagnostic(operation, error);
  return {
    ok: false,
    code: "unavailable",
    message: "Reservation operations could not be loaded. Please try again.",
  };
};
async function detailData(
  db: SupabaseClient<Database>,
  row: LifecycleRecord,
  isOwn: boolean,
  variantsBefore?: string,
): Promise<LifecycleDetailResult> {
  const [hold, original, suspension] = await Promise.all([
    db
      .from("vc_holds")
      .select("reservation_id,amount,status,debit_transaction_id")
      .eq("reservation_id", row.id)
      .maybeSingle(),
    db
      .from("reward_variants")
      .select(variantFields)
      .eq("id", row.variant_id)
      .maybeSingle(),
    db.rpc("get_reservation_stock_suspension", { p_reservation_id: row.id }),
  ]);
  if (suspension.error || typeof suspension.data !== "boolean")
    return failed("stock_suspension", suspension.error);
  if (hold.error) return failed("hold", hold.error);
  if (original.error) return failed("original_option", original.error);
  let originalStockSuspended = original.data?.reconciliation_blocked ?? false;
  if (suspension.data && !original.data && isOwn) {
    const held = await db.rpc("get_original_reservation_stock_suspension", {
      p_reservation_id: row.id,
    });
    if (held.error || typeof held.data !== "boolean")
      return failed("original_stock_suspension", held.error);
    originalStockSuspended = held.data;
  }
  let itemId = original.data?.item_id;
  if (!itemId && isOwn) {
    const resolved = await db.rpc("get_owned_reservation_item", {
      p_reservation_id: row.id,
    });
    if (resolved.error) return failed("owned_item", resolved.error);
    itemId = resolved.data ?? undefined;
  }
  const linkedIds = [
    ...new Set(
      [row.substitute_variant_id, row.fulfilled_variant_id].filter(
        (id): id is string => Boolean(id) && id !== row.variant_id,
      ),
    ),
  ];
  const linked =
    itemId && linkedIds.length
      ? await db
          .from("reward_variants")
          .select(variantFields)
          .in("id", linkedIds)
          .eq("item_id", itemId)
      : { data: [], error: null };
  if (linked.error) return failed("linked_option", linked.error);
  const optionFor = (id: string | null) =>
    id === row.variant_id
      ? original.data
      : (linked.data?.find((option) => option.id === id) ?? null);
  let options: LifecycleDetail["options"] = [];
  let nextVariantCursor: string | null = null;
  if (
    itemId &&
    isOwn &&
    ["reserved", "ready_for_collection"].includes(row.status)
  ) {
    let lookup = db
      .from("reward_variants")
      .select(variantFields)
      .eq("item_id", itemId)
      .eq("status", "published")
      .eq("reconciliation_blocked", false)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(26);
    if (variantsBefore) {
      const cursor = catalogueCursor(variantsBefore);
      if (!cursor.success) return failed("variant_cursor");
      lookup = lookup.or(
        `created_at.lt.${cursor.data.at},and(created_at.eq.${cursor.data.at},id.lt.${cursor.data.id})`,
      );
    }
    const result = await lookup;
    if (result.error) return failed("options", result.error);
    const page = cataloguePage(result.data ?? [], 25);
    options = page.items;
    nextVariantCursor = page.nextCursor;
  }
  return {
    ok: true,
    data: {
      row,
      stockSuspended: suspension.data,
      originalStockSuspended,
      hold: hold.data,
      original: original.data,
      agreedOption: optionFor(row.substitute_variant_id),
      fulfilledOption: optionFor(row.fulfilled_variant_id),
      options,
      nextVariantCursor,
      isOwn,
      deadlinePassed: Date.parse(row.expires_at) <= Date.now(),
    },
  };
}
export async function loadMemberLifecycle(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<LifecycleDetailResult> {
  const parsed = memberLifecycleQuerySchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      code: "invalid",
      message: "Choose a valid reservation from your history.",
    };
  try {
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error || !user)
      return {
        ok: false,
        code: "unauthenticated",
        message: "Sign in to manage your requests.",
      };
    const auth = await getUserAuthorization(db, user.id);
    if (auth.error) return failed("authorization");
    if (!canAccessRewards(auth))
      return {
        ok: false,
        code: "forbidden",
        message: "Rewards access is required.",
      };
    const result = await db
      .from("reward_reservations")
      .select(fields)
      .eq("id", parsed.data.reservation)
      .eq("user_id", user.id)
      .maybeSingle();
    if (result.error) return failed("own_reservation", result.error);
    if (!result.data)
      return {
        ok: false,
        code: "not_found",
        message: "This reservation is unavailable to your account.",
      };
    return await detailData(db, result.data, true, parsed.data.variantsBefore);
  } catch (error) {
    return failed("member_detail", error);
  }
}
export async function loadFulfillmentDesk(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<FulfillmentResult> {
  const parsed = fulfillmentQuerySchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      code: "invalid",
      message: "This operations link is invalid.",
    };
  try {
    const {
      data: { user },
      error,
    } = await db.auth.getUser();
    if (error || !user)
      return {
        ok: false,
        code: "unauthenticated",
        message: "Sign in to use the fulfillment desk.",
      };
    const auth = await getUserAuthorization(db, user.id);
    if (auth.error) return failed("authorization");
    if (!canOperateFulfillment(auth))
      return {
        ok: false,
        code: "forbidden",
        message: "A current global rewards custodian grant is required.",
      };
    const query = parsed.data;
    let lookup = db
      .from("reward_reservations")
      .select(`${fields},user_id` as const)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(26);
    if (query.state === "closed")
      lookup = lookup.in("status", [
        "fulfilled",
        "refunded",
        "cancelled",
        "expired",
        "failed",
      ]);
    else lookup = lookup.in("status", ["reserved", "ready_for_collection"]);
    if (query.state === "overdue")
      lookup = lookup.lte("expires_at", new Date().toISOString());
    if (query.before) {
      const cursor = catalogueCursor(query.before);
      if (!cursor.success) return failed("cursor");
      lookup = lookup.or(
        `created_at.lt.${cursor.data.at},and(created_at.eq.${cursor.data.at},id.lt.${cursor.data.id})`,
      );
    }
    const [result, selected] = await Promise.all([
      lookup,
      query.reservation
        ? db
            .from("reward_reservations")
            .select(`${fields},user_id` as const)
            .eq("id", query.reservation)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (result.error) return failed("desk", result.error);
    if (selected.error) return failed("desk_detail", selected.error);
    let detail: LifecycleDetail | null = null;
    if (selected.data) {
      const { user_id, ...row } = selected.data;
      const loaded = await detailData(db, row, user_id === user.id);
      if (!loaded.ok) return loaded;
      detail = { ...loaded.data, memberReference: user_id };
    }
    const page = cataloguePage(result.data ?? [], 25);
    return {
      ok: true,
      data: {
        rows: page.items,
        detail,
        detailMissing: Boolean(query.reservation && !selected.data),
        nextCursor: page.nextCursor,
        query,
      },
    };
  } catch (error) {
    return failed("desk", error);
  }
}
