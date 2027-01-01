import type {
  WalletEntry,
  WalletHistoryInput,
  WalletLedger,
} from "../types/wallet";
import { WALLET_PAGE_SIZE } from "../types/wallet";

export function walletHistoryPage(entries: WalletEntry[]) {
  const page = entries.slice(0, WALLET_PAGE_SIZE);
  const last = page.at(-1);
  return {
    entries: page,
    nextCursor:
      entries.length > WALLET_PAGE_SIZE && last
        ? `${last.created_at}~${last.id}`
        : null,
  };
}

export function walletHref(input: Partial<WalletHistoryInput> = {}) {
  const params = new URLSearchParams();
  params.set("ledger", input.ledger ?? "vc");
  if (input.before) params.set("before", input.before);
  if (input.entry) params.set("entry", input.entry);
  return `/rewards/wallet?${params.toString()}`;
}

export function walletEntryLabel(kind: WalletEntry["kind"]) {
  const labels: Record<WalletEntry["kind"], string> = {
    contribution_award: "Contribution award",
    award_correction: "Award correction",
    first_merge_bonus: "First-merge bonus",
    redemption_debit: "Reward fulfillment",
    reversal: "Linked reversal",
    qa_adjustment: "QA credit",
  };
  return labels[kind] ?? "Wallet adjustment";
}

export function formatWalletAmount(
  value: number,
  ledger?: WalletLedger,
  signed = false,
) {
  return `${signed && value > 0 ? "+" : ""}${new Intl.NumberFormat("en-IN").format(value)}${ledger ? ` ${ledger.toUpperCase()}` : ""}`;
}

export function formatWalletDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}
