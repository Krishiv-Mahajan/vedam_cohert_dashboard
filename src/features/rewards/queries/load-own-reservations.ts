import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessRewards } from "@/features/administration/utils/admin-authorization";
import { catalogueCursor } from "../types/catalogue";
import { cataloguePage } from "../utils/catalogue";
import {
  reservationsQuerySchema,
  type ReservationsResult,
  type ReservationRecord,
} from "../types/reservations";
const fields =
  "id, request_id, variant_id, vc_price, terms_snapshot, status, expires_at, created_at, closed_at, close_reason" as const;
export async function loadOwnReservations(
  db: SupabaseClient<Database>,
  input: unknown,
): Promise<ReservationsResult> {
  const parsed = reservationsQuerySchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      code: "invalid",
      message: "This reservation link is invalid.",
    };
  const diagnostic = (operation: string, error?: unknown) => {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string" &&
      /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code)
        ? error.code
        : "unknown";
    console.error("[RESERVATIONS_READ_FAILED]", { operation, code });
  };
  const unavailable = (
    operation: string,
    error?: unknown,
  ): ReservationsResult => {
    diagnostic(operation, error);
    return {
      ok: false,
      code: "unavailable",
      message: "Your requests could not be loaded. Please try again.",
    };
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
        message: "Sign in to view your requests.",
      };
    const auth = await getUserAuthorization(db, user.id);
    if (auth.error) return unavailable("authorization");
    if (!canAccessRewards(auth))
      return {
        ok: false,
        code: "forbidden",
        message: "Rewards access is required.",
      };
    const query = parsed.data;
    let list = db
      .from("reward_reservations")
      .select(fields)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(26);
    if (query.before) {
      const cursor = catalogueCursor(query.before);
      if (!cursor.success) return unavailable("cursor");
      list = list.or(
        `created_at.lt.${cursor.data.at},and(created_at.eq.${cursor.data.at},id.lt.${cursor.data.id})`,
      );
    }
    let selected = db
      .from("reward_reservations")
      .select(fields)
      .eq("user_id", user.id);
    if (query.reservation) selected = selected.eq("id", query.reservation);
    if (query.request) selected = selected.eq("request_id", query.request);
    const [rows, balance, detail] = await Promise.all([
      list,
      db
        .from("wallet_balances")
        .select("vc_available")
        .eq("user_id", user.id)
        .maybeSingle(),
      query.reservation || query.request
        ? selected.maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (rows.error) return unavailable("history", rows.error);
    if (detail.error) return unavailable("receipt", detail.error);
    const page = cataloguePage(rows.data ?? [], 25);
    const records: ReservationRecord[] = detail.data
      ? [...page.items, detail.data]
      : page.items;
    const ids = [...new Set(records.map((row) => row.id))];
    const holds = ids.length
      ? await db
          .from("vc_holds")
          .select("reservation_id, amount, status")
          .in("reservation_id", ids)
      : { data: [], error: null };
    if (holds.error) return unavailable("holds", holds.error);
    if (balance.error) diagnostic("balance", balance.error);
    const value = balance.data?.vc_available;
    if (balance.data && !Number.isSafeInteger(value))
      diagnostic("balance_validation");
    const availableVc = balance.error
      ? null
      : !balance.data
        ? 0
        : typeof value === "number" && Number.isSafeInteger(value)
          ? value
          : null;
    return {
      ok: true,
      data: {
        rows: page.items,
        detail: detail.data,
        detailMissing: Boolean(
          (query.reservation || query.request) && !detail.data,
        ),
        holds: holds.data ?? [],
        nextCursor: page.nextCursor,
        availableVc,
        query,
      },
    };
  } catch (error) {
    return unavailable("unexpected", error);
  }
}
