import { createClient } from "@/lib/supabase/server";
import {
  includedContributions,
  rankForXp,
  type LeaderboardEntry,
  type OwnAward,
  type OwnContribution,
  type OwnStanding,
  type OwnXpTransaction,
  type RecognitionAudience,
  type RecognitionPeriod,
} from "../types/recognition";

export interface RecognitionBoardResult {
  period: RecognitionPeriod | null;
  entries: LeaderboardEntry[];
  own: OwnStanding;
  error: string | null;
}

interface PeriodRow {
  id: string;
  name: string;
  audience: RecognitionAudience;
  cohort_id: string | null;
  starts_at: string;
  ends_at: string;
}

const EMPTY_STANDING: OwnStanding = { xp: 0, rank: null, contributions: [] };

/**
 * The latest published recognition period the member can see, its board, and
 * the member's own standing inside it.
 *
 * Rank comes from the `recognition_leaderboard` RPC, which already nets
 * reversals and enforces the audience. Own contributions are recomputed from
 * the member's own ledger rows with the same rules, because the RPC returns
 * names only and never a user id.
 */
export async function getRecognitionBoard(): Promise<RecognitionBoardResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      period: null,
      entries: [],
      own: EMPTY_STANDING,
      error: "Sign in to see recognition.",
    };
  }

  const { data: periodRows, error: periodError } = await supabase
    .from("recognition_periods")
    .select("id, name, audience, cohort_id, starts_at, ends_at")
    .eq("status", "published")
    .order("ends_at", { ascending: false })
    .limit(3);

  if (periodError) {
    return {
      period: null,
      entries: [],
      own: EMPTY_STANDING,
      error: "Could not load recognition periods just now.",
    };
  }

  const periods = (periodRows ?? []) as PeriodRow[];
  if (periods.length === 0) {
    return { period: null, entries: [], own: EMPTY_STANDING, error: null };
  }

  let period: PeriodRow | null = null;
  let entries: LeaderboardEntry[] = [];

  for (const candidate of periods) {
    const { data: rows, error: boardError } = await supabase.rpc(
      "recognition_leaderboard",
      { p_period_id: candidate.id },
    );

    if (boardError) {
      continue;
    }

    period = candidate;
    entries = (rows ?? []).map((row) => ({
      rank: Number(row.rank),
      displayName: row.display_name,
      xp: Number(row.xp),
    }));
    break;
  }

  if (!period) {
    return {
      period: null,
      entries: [],
      own: EMPTY_STANDING,
      error: "Could not load the recognition board just now.",
    };
  }

  const visiblePeriod: RecognitionPeriod = {
    id: period.id,
    name: period.name,
    audience: period.audience,
    cohortId: period.cohort_id,
    startsAt: period.starts_at,
    endsAt: period.ends_at,
  };

  const { data: wallet } = await supabase
    .from("wallets")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!wallet?.id) {
    return { period: visiblePeriod, entries, own: EMPTY_STANDING, error: null };
  }

  const { data: transactionRows, error: transactionError } = await supabase
    .from("xp_transactions")
    .select("id, award_id, amount, reverses_transaction_id")
    .eq("wallet_id", wallet.id)
    .limit(500);

  if (transactionError) {
    return {
      period: visiblePeriod,
      entries,
      own: EMPTY_STANDING,
      error: "Could not load your own XP just now.",
    };
  }

  const transactions: OwnXpTransaction[] = (transactionRows ?? []).map(
    (row) => ({
      id: row.id,
      awardId: row.award_id,
      amount: Number(row.amount),
      reversesTransactionId: row.reverses_transaction_id,
    }),
  );

  const awardIds = Array.from(
    new Set(
      transactions
        .map((transaction) => transaction.awardId)
        .filter((awardId): awardId is string => Boolean(awardId)),
    ),
  );

  let awards: OwnAward[] = [];

  if (awardIds.length > 0) {
    const { data: awardRows, error: awardError } = await supabase
      .from("contribution_awards")
      .select("id, tier, issued_at, contribution_claims ( cohort_id )")
      .in("id", awardIds);

    if (awardError) {
      return {
        period: visiblePeriod,
        entries,
        own: EMPTY_STANDING,
        error: "Could not load your awarded contributions just now.",
      };
    }

    awards = (
      (awardRows ?? []) as unknown as Array<{
        id: string;
        tier: string;
        issued_at: string;
        contribution_claims: { cohort_id: string } | null;
      }>
    ).map((row) => ({
      id: row.id,
      tier: row.tier,
      issuedAt: row.issued_at,
      cohortId: row.contribution_claims?.cohort_id ?? null,
    }));
  }

  const contributions: OwnContribution[] = includedContributions(
    transactions,
    awards,
    visiblePeriod,
  );
  const xp = contributions.reduce(
    (total, contribution) => total + contribution.xp,
    0,
  );

  return {
    period: visiblePeriod,
    entries,
    own: { xp, rank: rankForXp(entries, xp), contributions },
    error: null,
  };
}

export interface OwnRecognitionPreference {
  publicIdentityConsent: boolean;
  consentedAt: string | null;
}

/**
 * Fetches the caller's own public recognition consent preference (F26).
 */
export async function getOwnRecognitionPreference(): Promise<OwnRecognitionPreference> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { publicIdentityConsent: false, consentedAt: null };
  }

  const { data } = await supabase
    .from("recognition_preferences")
    .select("public_identity_consent, consented_at")
    .eq("user_id", user.id)
    .maybeSingle();

  return {
    publicIdentityConsent: Boolean(data?.public_identity_consent),
    consentedAt: data?.consented_at ?? null,
  };
}
