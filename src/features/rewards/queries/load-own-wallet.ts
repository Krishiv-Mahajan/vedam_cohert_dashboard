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

type WalletReadOperation =
  | "balance"
  | "pending_bonus"
  | "balance_validation"
  | "cursor_validation"
  | "history"
  | "holds"
  | "selected_entry"
  | "reversed_entry"
  | "correction"
  | "award"
  | "reservation"
  | "unexpected";
const failure = (
  operation: WalletReadOperation,
  error?: unknown,
): WalletResult => {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code)
      ? error.code
      : "unknown";
  // Raw database messages and exception text can contain SQL, credentials or PII.
  // Log only a fixed operation/category and validated diagnostic code.
  console.error("[WALLET_READ_FAILURE]", {
    operation,
    code,
    message: "Wallet read failed",
  });
  return {
    ok: false,
    code: "unavailable",
    message: "Your wallet could not be loaded. Please try again.",
  };
};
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
    if (balanceRes.error) return failure("balance", balanceRes.error);
    if (bonusRes.error) return failure("pending_bonus", bonusRes.error);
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
    if (!row.wallet_id) return failure("balance_validation");
    // Never turn missing/unsafe financial values into a misleading zero balance.
    const numbers = [
      row.xp_total,
      row.vc_posted,
      row.vc_held,
      row.vc_available,
    ];
    if (!numbers.every((n) => typeof n === "number" && Number.isSafeInteger(n)))
      return failure("balance_validation");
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
      if (!before.success) return failure("cursor_validation");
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
    if (historyRes.error) return failure("history", historyRes.error);
    if (holdsRes.error) return failure("holds", holdsRes.error);
    if (selectedRes.error) return failure("selected_entry", selectedRes.error);
    const normalize = (
      entry: NonNullable<typeof historyRes.data>[number],
    ): WalletEntry => ({
      ...entry,
      reservation_id: "reservation_id" in entry ? entry.reservation_id : null,
    });
    let detail: WalletEntryDetail | null = null;
    if (selectedRes.data) {
      const entry = normalize(selectedRes.data);
      // A reversal usually has no direct source IDs. Follow only an original
      // in the same wallet AND ledger, never a globally selected transaction.
      const originalRes = entry.reverses_transaction_id
        ? await selectEntries()
            .eq("wallet_id", balance.walletId)
            .eq("id", entry.reverses_transaction_id)
            .maybeSingle()
        : { data: null, error: null };
      if (originalRes.error)
        return failure("reversed_entry", originalRes.error);
      const original = originalRes.data ? normalize(originalRes.data) : null;
      const correctionId = entry.correction_id ?? original?.correction_id;
      const sourceAwardId = entry.award_id ?? original?.award_id;
      let correctionQuery = correctionId
        ? supabase
            .from("award_corrections")
            .select(
              "id, award_id, new_tier, reason, appeal_decision_id, created_at",
            )
            .eq("id", correctionId)
        : null;
      if (correctionQuery && sourceAwardId)
        correctionQuery = correctionQuery.eq("award_id", sourceAwardId);
      const correctionRes = correctionQuery
        ? await correctionQuery.maybeSingle()
        : { data: null, error: null };
      if (correctionRes.error)
        return failure("correction", correctionRes.error);
      const awardId = sourceAwardId ?? correctionRes.data?.award_id;
      const reservationId = entry.reservation_id ?? original?.reservation_id;
      const [awardRes, reservationRes] = await Promise.all([
        awardId
          ? supabase
              .from("contribution_awards")
              .select("id, tier, issued_at")
              .eq("id", awardId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        reservationId
          ? supabase
              .from("reward_reservations")
              .select(
                "id, request_id, status, vc_price, created_at, fulfilled_at",
              )
              .eq("id", reservationId)
              .eq("wallet_id", balance.walletId)
              .eq("user_id", user.id)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
      if (awardRes.error) return failure("award", awardRes.error);
      if (reservationRes.error)
        return failure("reservation", reservationRes.error);
      detail = {
        entry,
        original,
        correction: correctionRes.data,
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
  } catch (error) {
    return failure("unexpected", error);
  }
}
