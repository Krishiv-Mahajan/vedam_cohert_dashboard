import type { Database } from "@/types/database";

type ClaimStatus = Database["public"]["Enums"]["contribution_claim_status"];
type EvidenceCheckType = Database["public"]["Enums"]["evidence_check_type"];
type EvidenceCheckResult = Database["public"]["Enums"]["evidence_check_result"];
type ContributionTier = Database["public"]["Enums"]["contribution_tier"];

/**
 * The staff verification queue (F13 / W05).
 *
 * Everything here is a pure function of the claim's status and of the rules the
 * database commands already enforce, so the queue and the commands cannot
 * disagree: the review counts and the senior requirement mirror
 * finalize_contribution_claim, and the evidence checks mirror the
 * evidence_check_type enum.
 */

/** Claims a verification lead can act on, grouped by where they stand. */
export const VERIFICATION_QUEUE_STATUSES: ClaimStatus[] = [
  "submitted",
  "evidence_checks",
  "in_review",
  "awaiting_signoff",
  "needs_evidence",
  "held",
];

export type QueueBucket =
  "new" | "checking" | "reviewing" | "signoff" | "waiting_on_member" | "held";

export function queueBucket(status: ClaimStatus): QueueBucket | null {
  switch (status) {
    case "submitted":
      return "new";
    case "evidence_checks":
      return "checking";
    case "in_review":
      return "reviewing";
    case "awaiting_signoff":
      return "signoff";
    case "needs_evidence":
      return "waiting_on_member";
    case "held":
      return "held";
    default:
      return null;
  }
}

export const QUEUE_BUCKET_LABELS: Record<QueueBucket, string> = {
  new: "Awaiting evidence checks",
  checking: "Evidence checks in progress",
  reviewing: "In review",
  signoff: "Awaiting sign-off",
  waiting_on_member: "Waiting on the member",
  held: "Held",
};

/**
 * The checks a claim needs before it can reach a review. `attribution` is only
 * required when the pull request has more than one author, which the caller
 * knows from the claim's authors.
 */
export const REQUIRED_EVIDENCE_CHECKS: EvidenceCheckType[] = [
  "membership",
  "merge",
  "repository_eligibility",
  "authenticity",
  "duplicate",
];

export function requiredEvidenceChecks(
  authorCount: number,
): EvidenceCheckType[] {
  return authorCount > 1
    ? [...REQUIRED_EVIDENCE_CHECKS, "attribution"]
    : REQUIRED_EVIDENCE_CHECKS;
}

export interface EvidenceCheckRecord {
  checkType: EvidenceCheckType;
  result: EvidenceCheckResult;
}

/**
 * Checks with no passing record, and the checks that recorded a failure. The
 * latest record per type wins, which is why the caller passes them newest first.
 */
export function evidenceCheckStanding(
  recorded: EvidenceCheckRecord[],
  authorCount: number,
): { missing: EvidenceCheckType[]; failed: EvidenceCheckType[] } {
  const latest = new Map<EvidenceCheckType, EvidenceCheckResult>();

  for (const record of recorded) {
    if (!latest.has(record.checkType)) {
      latest.set(record.checkType, record.result);
    }
  }

  const missing: EvidenceCheckType[] = [];
  const failed: EvidenceCheckType[] = [];

  for (const check of requiredEvidenceChecks(authorCount)) {
    const result = latest.get(check);

    if (result === undefined) {
      missing.push(check);
    } else if (result !== "pass") {
      failed.push(check);
    }
  }

  return { missing, failed };
}

/**
 * How many independent reviews a tier needs before an award can be issued.
 * Mirrors finalize_contribution_claim: B3 and B4 need two, everything else one,
 * and B4 needs a senior review among them.
 */
export function requiredReviewsForTier(tier: ContributionTier): number {
  return tier === "B3" || tier === "B4" ? 2 : 1;
}

export function tierNeedsSeniorReview(tier: ContributionTier): boolean {
  return tier === "B4";
}

export interface ReviewRecord {
  reviewKind: "primary" | "independent" | "senior";
  passed: boolean;
}

/** Whether the reviews already recorded satisfy the tier's requirement. */
export function reviewStanding(
  reviews: ReviewRecord[],
  tier: ContributionTier,
): {
  required: number;
  passed: number;
  needsSenior: boolean;
  satisfied: boolean;
} {
  const required = requiredReviewsForTier(tier);
  const passed = reviews.filter((review) => review.passed).length;
  const needsSenior = tierNeedsSeniorReview(tier);
  const hasSenior = reviews.some(
    (review) => review.passed && review.reviewKind === "senior",
  );

  return {
    required,
    passed,
    needsSenior,
    satisfied: passed >= required && (!needsSenior || hasSenior),
  };
}

/** The reviewer kinds still needed for this tier. */
export function nextReviewKinds(
  reviews: ReviewRecord[],
  tier: ContributionTier,
): Array<"primary" | "independent" | "senior"> {
  const kinds: Array<"primary" | "independent" | "senior"> = [];
  const hasPassed = (kind: "primary" | "independent" | "senior") =>
    reviews.some((review) => review.passed && review.reviewKind === kind);

  if (!hasPassed("primary")) {
    kinds.push("primary");
  }

  const required = requiredReviewsForTier(tier);

  if (required > 1 && !hasPassed("independent")) {
    kinds.push("independent");
  }

  if (tierNeedsSeniorReview(tier) && !hasPassed("senior")) {
    kinds.push("senior");
  }

  return kinds;
}
