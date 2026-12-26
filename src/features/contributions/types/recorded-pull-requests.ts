import type { ClaimPullRequestState, ContributionClaimStatus } from "./claims";
import type { RepositoryCategory } from "../utils/issue-domain";

export interface EligibilityPreview {
  expectedAward: "eligible" | "zero";
  categoryAtMerge: RepositoryCategory | "unclassified";
  reason: string;
}

export interface RepositoryClassificationWindow {
  repositoryId: string;
  category: RepositoryCategory;
  effectivePeriod: string;
}

/**
 * The pull requests a member has recorded (F12 / S09).
 */
export interface RecordedPullRequest {
  id: string;
  repositoryId: string;
  number: number;
  title: string;
  htmlUrl: string;
  state: ClaimPullRequestState;
  mergedAt: string | null;
  repositoryName: string;
  claimStatus: ContributionClaimStatus | null;
  eligibilityPreview: EligibilityPreview;
}

export interface RecordedPullRequestRowInput {
  id: string;
  repository_id: string;
  number: number;
  title: string;
  html_url: string;
  state: ClaimPullRequestState;
  merged_at: string | null;
  repositories: { full_name: string } | null;
  contribution_claims:
    | { status: ContributionClaimStatus }
    | { status: ContributionClaimStatus }[]
    | null;
}

export function pickClaimStatus(
  embed: RecordedPullRequestRowInput["contribution_claims"],
): ContributionClaimStatus | null {
  if (!embed) {
    return null;
  }
  if (Array.isArray(embed)) {
    return embed[0]?.status ?? null;
  }
  return embed.status ?? null;
}

function parseTstzRange(range: string): {
  lowerMs: number;
  lowerInclusive: boolean;
  upperMs: number | null;
  upperInclusive: boolean;
} | null {
  const trimmed = range.trim();
  if (trimmed.length < 3 || trimmed === "empty") return null;
  const lowerInclusive = trimmed.startsWith("[");
  const upperInclusive = trimmed.endsWith("]");
  const inner = trimmed.slice(1, -1);
  const commaIdx = inner.indexOf(",");
  if (commaIdx === -1) return null;

  const rawLower = inner.slice(0, commaIdx).replace(/^"|"$/g, "").trim();
  const rawUpper = inner
    .slice(commaIdx + 1)
    .replace(/^"|"$/g, "")
    .trim();

  const lowerMs = Date.parse(rawLower);
  if (Number.isNaN(lowerMs)) return null;

  let upperMs: number | null = null;
  if (rawUpper.length > 0 && rawUpper.toLowerCase() !== "infinity") {
    const parsedUpper = Date.parse(rawUpper);
    if (Number.isNaN(parsedUpper)) return null;
    upperMs = parsedUpper;
  }

  return { lowerMs, lowerInclusive, upperMs, upperInclusive };
}

function rangeContains(range: string, timestampMs: number): boolean {
  const parsed = parseTstzRange(range);
  if (!parsed) return false;
  const afterLower = parsed.lowerInclusive
    ? timestampMs >= parsed.lowerMs
    : timestampMs > parsed.lowerMs;
  if (!afterLower) return false;
  if (parsed.upperMs === null) return true;
  return parsed.upperInclusive
    ? timestampMs <= parsed.upperMs
    : timestampMs < parsed.upperMs;
}

function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function evaluateEligibilityPreview(
  row: Pick<RecordedPullRequestRowInput, "state" | "merged_at">,
  classifications: RepositoryClassificationWindow[],
): EligibilityPreview {
  if (row.state === "closed") {
    return {
      expectedAward: "zero",
      categoryAtMerge: "unclassified",
      reason:
        "Closed without merging — unmerged pull requests cannot earn XP or VC (expected award: 0).",
    };
  }

  if (row.state === "open") {
    const nowMs = Date.now();
    const current = classifications.find((c) =>
      rangeContains(c.effectivePeriod, nowMs),
    );
    const category = current?.category ?? "unclassified";
    if (category === "verified") {
      return {
        expectedAward: "eligible",
        categoryAtMerge: "verified",
        reason:
          "Repository is currently Verified — once merged while Verified, this PR will be eligible for verification.",
      };
    }
    return {
      expectedAward: "zero",
      categoryAtMerge: category,
      reason: `Open PR in a ${category} repository — only PRs merged while a repository is Verified earn XP or VC (expected award: 0).`,
    };
  }

  const mergeMs = row.merged_at ? Date.parse(row.merged_at) : Number.NaN;
  if (Number.isNaN(mergeMs)) {
    return {
      expectedAward: "zero",
      categoryAtMerge: "unclassified",
      reason:
        "Merge timestamp unavailable — expected award: 0 XP / 0 VC until verified.",
    };
  }

  const atMerge = classifications.find((c) =>
    rangeContains(c.effectivePeriod, mergeMs),
  );
  const categoryAtMerge = atMerge?.category ?? "unclassified";

  if (categoryAtMerge === "verified") {
    return {
      expectedAward: "eligible",
      categoryAtMerge: "verified",
      reason:
        "Merged while repository was Verified — eligible for verification and award.",
    };
  }

  const futureVerified = classifications
    .filter((c) => c.category === "verified")
    .map((c) => parseTstzRange(c.effectivePeriod)?.lowerMs ?? Number.NaN)
    .filter((lowerMs) => !Number.isNaN(lowerMs) && lowerMs > mergeMs)
    .sort((a, b) => a - b)[0];

  if (futureVerified !== undefined) {
    return {
      expectedAward: "zero",
      categoryAtMerge,
      reason: `Merged before repository became Verified on ${formatShortDate(futureVerified)} — expected award: 0 XP / 0 VC.`,
    };
  }

  return {
    expectedAward: "zero",
    categoryAtMerge,
    reason: `Repository was ${categoryAtMerge} on the merge date — expected award: 0 XP / 0 VC.`,
  };
}

export function mapRecordedPullRequest(
  row: RecordedPullRequestRowInput,
  classifications: RepositoryClassificationWindow[] = [],
): RecordedPullRequest {
  return {
    id: row.id,
    repositoryId: row.repository_id,
    number: row.number,
    title: row.title,
    htmlUrl: row.html_url,
    state: row.state,
    mergedAt: row.merged_at,
    repositoryName: row.repositories?.full_name ?? "Unknown repository",
    claimStatus: pickClaimStatus(row.contribution_claims),
    eligibilityPreview: evaluateEligibilityPreview(row, classifications),
  };
}
