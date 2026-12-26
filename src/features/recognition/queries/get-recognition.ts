import { createClient } from "@/lib/supabase/server";
import { resolveActiveConsentPolicy } from "@/features/portfolio/queries/get-my-portfolio";
import {
  includedContributions,
  rankForXp,
  type CohortOption,
  type LeaderboardEntry,
  type ManagedRecognitionPeriod,
  type OwnAward,
  type OwnContribution,
  type OwnStanding,
  type OwnXpTransaction,
  type RecognitionAudience,
  type RecognitionConsentState,
  type RecognitionPeriod,
  type RecognitionPeriodStatus,
} from "../types/recognition";

export interface RecognitionBoardResult {
  periods: RecognitionPeriod[];
  period: RecognitionPeriod | null;
  entries: LeaderboardEntry[];
  own: OwnStanding;
  consent: RecognitionConsentState;
  canManagePeriods: boolean;
  managedPeriods: ManagedRecognitionPeriod[];
  cohorts: CohortOption[];
  currentUserId: string | null;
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

interface ManagedPeriodRow extends PeriodRow {
  status: RecognitionPeriodStatus;
  drafted_by: string;
  approved_by: string | null;
  published_by: string | null;
  published_at: string | null;
}

const EMPTY_STANDING: OwnStanding = { xp: 0, rank: null, contributions: [] };

const DEFAULT_CONSENT: RecognitionConsentState = {
  publicIdentityConsent: false,
  consentedAt: null,
  policyAvailable: false,
  policyVersionId: null,
  policyReason: "Consent policy is not approved yet.",
};

function toPeriod(row: PeriodRow): RecognitionPeriod {
  return {
    id: row.id,
    name: row.name,
    audience: row.audience,
    cohortId: row.cohort_id,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
  };
}

/**
 * Loads published recognition periods, the selected period's board, the
 * member's own standing and public-identity consent, plus period management
 * data for users holding community_publisher or governance grants.
 */
export async function getRecognitionBoard(
  selectedPeriodId?: string,
): Promise<RecognitionBoardResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      periods: [],
      period: null,
      entries: [],
      own: EMPTY_STANDING,
      consent: DEFAULT_CONSENT,
      canManagePeriods: false,
      managedPeriods: [],
      cohorts: [],
      currentUserId: null,
      error: "Sign in to see recognition.",
    };
  }

  const nowIso = new Date().toISOString();

  const [
    { data: periodRows, error: periodError },
    { data: prefRow },
    consentPolicy,
    { data: grantRows },
  ] = await Promise.all([
    supabase
      .from("recognition_periods")
      .select("id, name, audience, cohort_id, starts_at, ends_at")
      .eq("status", "published")
      .order("ends_at", { ascending: false })
      .limit(12),
    supabase
      .from("recognition_preferences")
      .select("public_identity_consent, consented_at")
      .eq("user_id", user.id)
      .maybeSingle(),
    resolveActiveConsentPolicy(supabase),
    supabase
      .from("role_grants")
      .select("id, role, status, valid_from, valid_until")
      .eq("user_id", user.id)
      .in("role", ["community_publisher", "governance"])
      .eq("status", "active"),
  ]);

  const consent: RecognitionConsentState = {
    publicIdentityConsent: Boolean(prefRow?.public_identity_consent),
    consentedAt: prefRow?.consented_at ?? null,
    policyAvailable: consentPolicy.available,
    policyVersionId: consentPolicy.policyVersionId,
    policyReason: consentPolicy.reason,
  };

  const canManagePeriods = (grantRows ?? []).some((g) => {
    if (g.valid_from > nowIso) return false;
    if (g.valid_until && g.valid_until <= nowIso) return false;
    return true;
  });

  let managedPeriods: ManagedRecognitionPeriod[] = [];
  let cohorts: CohortOption[] = [];

  if (canManagePeriods) {
    const [{ data: allPeriodRows }, { data: cohortRows }] = await Promise.all([
      supabase
        .from("recognition_periods")
        .select(
          "id, name, audience, cohort_id, starts_at, ends_at, status, drafted_by, approved_by, published_by, published_at",
        )
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("cohorts")
        .select("id, code, name")
        .order("intake_number", { ascending: false })
        .limit(25),
    ]);

    managedPeriods = ((allPeriodRows ?? []) as ManagedPeriodRow[]).map(
      (row) => ({
        ...toPeriod(row),
        status: row.status,
        draftedBy: row.drafted_by,
        approvedBy: row.approved_by,
        publishedBy: row.published_by,
        publishedAt: row.published_at,
      }),
    );

    cohorts = (cohortRows ?? []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
    }));
  }

  if (periodError) {
    return {
      periods: [],
      period: null,
      entries: [],
      own: EMPTY_STANDING,
      consent,
      canManagePeriods,
      managedPeriods,
      cohorts,
      currentUserId: user.id,
      error: "Could not load recognition periods just now.",
    };
  }

  const rawPeriods = (periodRows ?? []) as PeriodRow[];
  const periods = rawPeriods.map(toPeriod);

  if (rawPeriods.length === 0) {
    return {
      periods: [],
      period: null,
      entries: [],
      own: EMPTY_STANDING,
      consent,
      canManagePeriods,
      managedPeriods,
      cohorts,
      currentUserId: user.id,
      error: null,
    };
  }

  const orderedCandidates = selectedPeriodId
    ? [
        ...rawPeriods.filter((row) => row.id === selectedPeriodId),
        ...rawPeriods.filter((row) => row.id !== selectedPeriodId),
      ]
    : rawPeriods;

  let period: PeriodRow | null = null;
  let entries: LeaderboardEntry[] = [];

  for (const candidate of orderedCandidates) {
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
      periods,
      period: null,
      entries: [],
      own: EMPTY_STANDING,
      consent,
      canManagePeriods,
      managedPeriods,
      cohorts,
      currentUserId: user.id,
      error: "Could not load the recognition board just now.",
    };
  }

  const visiblePeriod = toPeriod(period);

  const { data: wallet } = await supabase
    .from("wallets")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!wallet?.id) {
    return {
      periods,
      period: visiblePeriod,
      entries,
      own: EMPTY_STANDING,
      consent,
      canManagePeriods,
      managedPeriods,
      cohorts,
      currentUserId: user.id,
      error: null,
    };
  }

  const { data: transactionRows, error: transactionError } = await supabase
    .from("xp_transactions")
    .select("id, award_id, amount, reverses_transaction_id")
    .eq("wallet_id", wallet.id)
    .limit(500);

  if (transactionError) {
    return {
      periods,
      period: visiblePeriod,
      entries,
      own: EMPTY_STANDING,
      consent,
      canManagePeriods,
      managedPeriods,
      cohorts,
      currentUserId: user.id,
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
        periods,
        period: visiblePeriod,
        entries,
        own: EMPTY_STANDING,
        consent,
        canManagePeriods,
        managedPeriods,
        cohorts,
        currentUserId: user.id,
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
    periods,
    period: visiblePeriod,
    entries,
    own: { xp, rank: rankForXp(entries, xp), contributions },
    consent,
    canManagePeriods,
    managedPeriods,
    cohorts,
    currentUserId: user.id,
    error: null,
  };
}
