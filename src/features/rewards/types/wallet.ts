import { z } from "zod";
import type { Database } from "@/types/database";

export const WALLET_PAGE_SIZE = 25;
export const WALLET_HOLD_LIMIT = 10;
const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const cursor = z.object({ at: z.iso.datetime({ offset: true }), id: uuid });

export function parseWalletCursor(value: string) {
  const [at, id, extra] = value.split("~");
  return extra === undefined
    ? cursor.safeParse({ at, id })
    : cursor.safeParse({});
}

export const walletHistorySchema = z
  .object({
    ledger: z.enum(["vc", "xp"]).default("vc"),
    before: z
      .string()
      .max(128)
      .refine((v) => parseWalletCursor(v).success, "Invalid history cursor")
      .optional(),
    entry: uuid.optional(),
  })
  .strict();

export type WalletHistoryInput = z.infer<typeof walletHistorySchema>;
export type WalletLedger = WalletHistoryInput["ledger"];
export type WalletBalance = {
  walletId: string;
  xp: number;
  posted: number;
  held: number;
  available: number;
};
export type WalletEntry = Pick<
  Database["public"]["Tables"]["vc_transactions"]["Row"],
  | "id"
  | "amount"
  | "kind"
  | "created_at"
  | "award_id"
  | "correction_id"
  | "reverses_transaction_id"
  | "policy_version_id"
  | "reason"
> & { reservation_id: string | null };
export type WalletHold = Pick<
  Database["public"]["Tables"]["vc_holds"]["Row"],
  "id" | "amount" | "created_at" | "reservation_id"
>;
export type WalletEntryDetail = {
  entry: WalletEntry;
  original: WalletEntry | null;
  correction: Pick<
    Database["public"]["Tables"]["award_corrections"]["Row"],
    | "id"
    | "award_id"
    | "new_tier"
    | "reason"
    | "appeal_decision_id"
    | "created_at"
  > | null;
  award: Pick<
    Database["public"]["Tables"]["contribution_awards"]["Row"],
    "id" | "tier" | "issued_at"
  > | null;
  reservation: Pick<
    Database["public"]["Tables"]["reward_reservations"]["Row"],
    "id" | "request_id" | "status" | "vc_price" | "created_at" | "fulfilled_at"
  > | null;
};
export type WalletData = {
  input: WalletHistoryInput;
  balance: WalletBalance | null;
  entries: WalletEntry[];
  nextCursor: string | null;
  holds: WalletHold[];
  moreHolds: boolean;
  pendingBonus: boolean;
  detail: WalletEntryDetail | null;
  entryUnavailable: boolean;
};
export type WalletResult =
  | { ok: true; data: WalletData }
  | {
      ok: false;
      code: "unauthenticated" | "invalid_query" | "unavailable";
      message: string;
    };
