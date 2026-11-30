import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  WALLET_PAGE_SIZE,
  WALLET_HOLD_LIMIT,
  parseWalletCursor,
  walletHistorySchema,
  type WalletResult,
  type WalletEntry,
  type WalletEntryDetail,
} from "../types/wallet";
import { walletHistoryPage } from "../utils/wallet-history";

const failure = (): WalletResult => ({
  ok: false,
  code: "unavailable",
  message: "Your wallet could not be loaded. Please try again.",
});
const fields =
  "id, amount, kind, created_at, award_id, correction_id, reverses_transaction_id, policy_version_id, reason" as const;

/** Read-only member projection. Actor and wallet are resolved from the validated session,
 * never URL IDs. RLS remains active, even for staff viewing their own wallet. */
export async function loadOwnWallet(
  supabase: SupabaseClient<Database>,
  query: unknown,
): Promise<WalletResult> {
  const parsed = walletHistorySchema.safeParse(query);
  if (!parsed.success)
    return {
      ok: false,
      code: "invalid_query",
      message:
        "This wallet link is invalid. Open the latest wallet entries to continue.",
    };
  const input = parsed.data;
  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user)
      return {
        ok: false,
        code: "unauthenticated",
        message: "Sign in to view your wallet.",
      };
    const [balanceRes, bonusRes] = await Promise.all([
      supabase
        .from("wallet_balances")
        .select("wallet_id, xp_total, vc_posted, vc_held, vc_available")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("first_merge_bonuses")
        .select("id")
        .eq("user_id", user.id)
        .eq("status", "held")
        .maybeSingle(),
    ]);
    if (balanceRes.error || bonusRes.error) return failure();
    const base = {
      input,
      entries: [],
      nextCursor: null,
      holds: [],
      moreHolds: false,
      pendingBonus: Boolean(bonusRes.data),
      detail: null,
      entryUnavailable: Boolean(input.entry),
    };
    if (!balanceRes.data) return { ok: true, data: { ...base, balance: null } };
    const row = balanceRes.data;
    if (!row.wallet_id) return failure();
    // Never turn missing/unsafe financial values into a misleading zero balance.
    const numbers = [
      row.xp_total,
      row.vc_posted,
      row.vc_held,
      row.vc_available,
    ];
    if (!numbers.every((n) => typeof n === "number" && Number.isSafeInteger(n)))
      return failure();
    const balance = {
      walletId: row.wallet_id,
      xp: row.xp_total!,
      posted: row.vc_posted!,
      held: row.vc_held!,
      available: row.vc_available!,
    };
    const selectEntries = () =>
      input.ledger === "xp"
        ? supabase.from("xp_transactions").select(fields)
        : supabase
            .from("vc_transactions")
            .select(
              "id, amount, kind, created_at, award_id, correction_id, reverses_transaction_id, policy_version_id, reason, reservation_id",
            );
    let history = selectEntries()
      .eq("wallet_id", balance.walletId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(WALLET_PAGE_SIZE + 1);
    if (input.before) {
      const before = parseWalletCursor(input.before);
      if (!before.success) return failure();
      history = history.or(
        `created_at.lt.${before.data.at},and(created_at.eq.${before.data.at},id.lt.${before.data.id})`,
      );
    }
    const [historyRes, holdsRes, selectedRes] = await Promise.all([
      history,
      supabase
        .from("vc_holds")
        .select("id, amount, created_at, reservation_id")
        .eq("wallet_id", balance.walletId)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(WALLET_HOLD_LIMIT + 1),
      input.entry
        ? selectEntries()
            .eq("wallet_id", balance.walletId)
            .eq("id", input.entry)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (historyRes.error || holdsRes.error || selectedRes.error)
      return failure();
    const normalize = (
      entry: NonNullable<typeof historyRes.data>[number],
    ): WalletEntry => ({
      ...entry,
      reservation_id: "reservation_id" in entry ? entry.reservation_id : null,
    });
    let detail: WalletEntryDetail | null = null;
    if (selectedRes.data) {
      const entry = normalize(selectedRes.data);
      const [awardRes, reservationRes] = await Promise.all([
        entry.award_id
          ? supabase
              .from("contribution_awards")
              .select("id, tier, issued_at")
              .eq("id", entry.award_id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        entry.reservation_id
          ? supabase
              .from("reward_reservations")
              .select(
                "id, request_id, status, vc_price, created_at, fulfilled_at",
              )
              .eq("id", entry.reservation_id)
              .eq("wallet_id", balance.walletId)
              .eq("user_id", user.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (awardRes.error || reservationRes.error) return failure();
      detail = {
        entry,
        award: awardRes.data,
        reservation: reservationRes.data,
      };
    }
    return {
      ok: true,
      data: {
        ...base,
        balance,
        ...walletHistoryPage((historyRes.data ?? []).map(normalize)),
        holds: (holdsRes.data ?? []).slice(0, WALLET_HOLD_LIMIT),
        moreHolds: (holdsRes.data?.length ?? 0) > WALLET_HOLD_LIMIT,
        detail,
        entryUnavailable: Boolean(input.entry && !detail),
      },
    };
  } catch {
    return failure();
  }
}
