import type { Database } from "@/types/database";

/**
 * Types and pure helpers for recognition (F26 / S16).
 *
 * Rank comes from verified contribution XP only. Spending VC, stars, followers
 * and attendance never move it, and an identity appears only where the member
 * has consented to be named.
 */

export type RecognitionAudience =
  Database["public"]["Enums"]["recognition_audience"];

export const AUDIENCE_LABELS: Record<RecognitionAudience, string> = {
  cohort: "This cohort",
  newcomers: "Active newcomers",
  alumni: "Alumni",
  public: "Everyone",
};

export interface RecognitionPeriod {
  id: string;
  name: string;
  audience: RecognitionAudience;
  cohortId: string | null;
  startsAt: string;
  endsAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  displayName: string | null;
  xp: number;
}

export interface OwnContribution {
  awardId: string;
  tier: string;
  issuedAt: string;
  xp: number;
}

export interface OwnStanding {
  xp: number;
  rank: number | null;
  contributions: OwnContribution[];
}

export interface OwnXpTransaction {
  id: string;
  awardId: string | null;
  amount: number;
  reversesTransactionId: string | null;
}

export interface OwnAward {
  id: string;
  tier: string;
  issuedAt: string;
  cohortId: string | null;
}

export function describeAudience(audience: RecognitionAudience): string {
  return AUDIENCE_LABELS[audience] ?? "Members";
}

export function maskEntry(entry: LeaderboardEntry): string {
  return entry.displayName && entry.displayName.trim().length > 0
    ? entry.displayName
    : "Private member";
}

/**
 * Net XP per award, mirroring `public.recognition_leaderboard`:
 * a reversal carries the award of the transaction it reverses, so a reversed
 * award nets to zero instead of counting twice.
 */
export function netXpByAward(
  transactions: OwnXpTransaction[],
): Map<string, number> {
  const awardOfTransaction = new Map<string, string | null>();
  for (const transaction of transactions) {
    awardOfTransaction.set(transaction.id, transaction.awardId);
  }

  const net = new Map<string, number>();
  for (const transaction of transactions) {
    const awardId =
      transaction.awardId ??
      (transaction.reversesTransactionId
        ? (awardOfTransaction.get(transaction.reversesTransactionId) ?? null)
        : null);

    if (!awardId) {
      continue;
    }

    net.set(awardId, (net.get(awardId) ?? 0) + transaction.amount);
  }

  return net;
}

/**
 * The member's own contributions inside a published period, using the same
 * window and cohort rules the leaderboard applies.
 */
export function includedContributions(
  transactions: OwnXpTransaction[],
  awards: OwnAward[],
  period: RecognitionPeriod,
): OwnContribution[] {
  const net = netXpByAward(transactions);
  const startsAt = Date.parse(period.startsAt);
  const endsAt = Date.parse(period.endsAt);

  return awards
    .filter((award) => {
      const issuedAt = Date.parse(award.issuedAt);
      if (Number.isNaN(issuedAt) || issuedAt < startsAt || issuedAt >= endsAt) {
        return false;
      }
      if (period.cohortId && award.cohortId !== period.cohortId) {
        return false;
      }
      return (net.get(award.id) ?? 0) > 0;
    })
    .map((award) => ({
      awardId: award.id,
      tier: award.tier,
      issuedAt: award.issuedAt,
      xp: net.get(award.id) ?? 0,
    }))
    .sort(
      (left, right) => Date.parse(right.issuedAt) - Date.parse(left.issuedAt),
    );
}

/**
 * Where the member sits on a published board. Ranks come from the RPC, so the
 * position is counted from XP values rather than guessed from a display name
 * (an unconsented member has no name on the board at all).
 */
export function rankForXp(
  entries: LeaderboardEntry[],
  xp: number,
): number | null {
  if (xp <= 0) {
    return null;
  }
  const ahead = entries.filter((entry) => entry.xp > xp).length;
  return ahead + 1;
}

export function summariseOwnStanding(standing: OwnStanding): string {
  if (standing.xp <= 0) {
    return "No verified contribution XP inside this period yet.";
  }
  const contributions =
    standing.contributions.length === 1
      ? "1 verified contribution"
      : `${standing.contributions.length} verified contributions`;
  if (standing.rank === null) {
    return `${standing.xp} XP from ${contributions}.`;
  }
  return `${standing.xp} XP from ${contributions}, ranked #${standing.rank}.`;
}
