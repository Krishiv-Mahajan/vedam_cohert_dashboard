import { z } from "zod";
import type { Database } from "@/types/database";
import {
  CLASSIFICATION_STATE_BATCH_SIZE,
  GOVERNANCE_ISSUE_LIMIT,
  GOVERNANCE_REPOSITORY_LIMIT,
  ISSUE_BANK_LIMIT,
  REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE,
  REPOSITORY_HISTORY_MAX_PAGE_SIZE,
  TRACK_LIMIT,
  chunkArray,
  doesIssueUrlMatchRepository,
  evaluateIssueClaimPolicy,
  formatEligibilityDate,
  getClassificationLifecycleStatus,
  getPeriodState,
  isValidGitHubIssueUrl,
  parseTimestampMs,
  resolveClassificationTimeline,
  safeGitHubUrl,
  takeBounded,
  type ClassificationLifecycleStatus,
  type IssueClaimPolicyState,
  type IssueClaimsPolicyInput,
  type PeriodState,
  type PolicyVersionLike,
  type RepositoryCategory,
} from "../utils/issue-domain";

export {
  CLASSIFICATION_STATE_BATCH_SIZE,
  GOVERNANCE_ISSUE_LIMIT,
  GOVERNANCE_REPOSITORY_LIMIT,
  ISSUE_BANK_LIMIT,
  REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE,
  REPOSITORY_HISTORY_MAX_PAGE_SIZE,
  TRACK_LIMIT,
  chunkArray,
  doesIssueUrlMatchRepository,
  evaluateIssueClaimPolicy,
  formatEligibilityDate,
  getClassificationLifecycleStatus,
  getPeriodState,
  isValidGitHubIssueUrl,
  parseTimestampMs,
  resolveClassificationTimeline,
  safeGitHubUrl,
  takeBounded,
  type ClassificationLifecycleStatus,
  type IssueClaimPolicyState,
  type IssueClaimsPolicyInput,
  type PeriodState,
  type PolicyVersionLike,
  type RepositoryCategory,
};

export type CuratedIssueStatus =
  Database["public"]["Enums"]["curated_issue_status"];
export type MissionDifficulty =
  Database["public"]["Enums"]["mission_difficulty"];
export type IssueClaimStatus =
  Database["public"]["Enums"]["issue_claim_status"];
export type SyncStatus = Database["public"]["Enums"]["sync_status"];

export const REPOSITORY_CATEGORIES = [
  "practice",
  "listed",
  "verified",
] as const satisfies readonly RepositoryCategory[];

export const CURATED_ISSUE_STATUSES = [
  "open",
  "closed",
  "stale",
] as const satisfies readonly CuratedIssueStatus[];

export const MISSION_DIFFICULTIES = [
  "foundation",
  "standard",
  "stretch",
] as const satisfies readonly MissionDifficulty[];

export const ISSUE_CLAIM_STATUSES = [
  "active",
  "released",
  "expired",
  "completed",
] as const satisfies readonly IssueClaimStatus[];

export const SYNC_STATUSES = [
  "ok",
  "retrying",
  "rate_limited",
  "unavailable",
  "manual_review",
] as const satisfies readonly SyncStatus[];

// ============================================================================
// Standard Action Result Contract (docs/API_CONVENTIONS.md)
// ============================================================================

export type ActionErrorCode =
  | "unauthorized"
  | "forbidden"
  | "validation_error"
  | "not_found"
  | "conflict"
  | "policy_blocked"
  | "internal_error";

export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: ActionErrorCode;
      message: string;
      fieldErrors?: Record<string, string[]>;
    };

// ============================================================================
// Domain Helpers — Effective Period, Eligibility & Stale Claim Logic
// ============================================================================

export interface ParsedEffectivePeriod {
  start: string | null;
  end: string | null;
  isOpenEnded: boolean;
  raw: string;
}

/**
 * Parses PostgreSQL tstzrange text representation returned by PostgREST,
 * e.g. `["2026-11-22 10:00:00+00",)` or `["2026-11-22 10:00:00+00","2026-11-25 10:00:00+00")`.
 */
export function parseEffectivePeriod(value: unknown): ParsedEffectivePeriod {
  if (typeof value !== "string") {
    return { start: null, end: null, isOpenEnded: false, raw: "" };
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === "empty" || trimmed.length < 3) {
    return { start: null, end: null, isOpenEnded: false, raw: trimmed };
  }

  const first = trimmed[0];
  const last = trimmed[trimmed.length - 1];
  if ((first !== "[" && first !== "(") || (last !== "]" && last !== ")")) {
    return { start: null, end: null, isOpenEnded: false, raw: trimmed };
  }

  const inner = trimmed.slice(1, -1);
  const commaIdx = inner.indexOf(",");
  if (commaIdx === -1) {
    return { start: null, end: null, isOpenEnded: false, raw: trimmed };
  }

  const cleanBound = (segment: string): string | null => {
    const cleaned = segment.trim().replace(/^"|"$/g, "").trim();
    if (!cleaned || cleaned === "infinity" || cleaned === "-infinity") {
      return null;
    }
    const ms = parseTimestampMs(cleaned);
    return ms === null ? cleaned : new Date(ms).toISOString();
  };

  const start = cleanBound(inner.slice(0, commaIdx));
  const end = cleanBound(inner.slice(commaIdx + 1));

  return {
    start,
    end,
    isOpenEnded: end === null && start !== null,
    raw: trimmed,
  };
}

// Offset must be a complete PostgreSQL-accepted form (Z, ±HH, ±HHMM,
// ±HHMMSS, ±HH:MM or ±HH:MM:SS). Mixed spellings like +0530:00 and non-ASCII
// whitespace such as non-breaking spaces never match, so malformed cursors
// fail validation up front instead of reaching PostgreSQL (SQLSTATE 22007 /
// 22009) and surfacing as a generic internal error (Issues #29, #30).
const POSTGRES_TIMESTAMPTZ_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))? *(?:(Z|z)|([+-])(?:(\d{2}):(\d{2})(?::(\d{2}))?|(\d{2})(\d{2})?(\d{2})?))$/;

/**
 * Parses a PostgreSQL `timestamptz` / ISO-8601 timestamp string into exact UTC
 * epoch microseconds (`bigint`), normalizing timezone offsets and rounding
 * >6 fractional digits using PostgreSQL-compatible round-half-to-even (`rint`).
 * Returns `null` for malformed dates, out-of-range clock/offset fields,
 * strings without an explicit timezone specifier, mixed offset spellings
 * (e.g. `+0530:00`), or non-ASCII whitespace such as non-breaking spaces.
 */
export function parseTimestampMicros(value: unknown): bigint | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  const match = POSTGRES_TIMESTAMPTZ_RE.exec(trimmed);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const frac = match[7] ?? "";
  const isUtcZ = Boolean(match[8]);
  const tzSignChar = match[9];
  // Colon-style offsets (±HH:MM[:SS]) capture groups 10-12; compact offsets
  // (±HH[MM[SS]]) capture groups 13-15.
  const isColonOffset = match[10] !== undefined;
  const tzHourStr = isColonOffset ? match[10] : match[13];
  const tzMinStr = isColonOffset ? match[11] : match[14];
  const tzSecStr = isColonOffset ? match[12] : match[15];

  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  let offsetSeconds = 0;
  if (!isUtcZ) {
    const tzHour = Number(tzHourStr);
    const tzMin = tzMinStr !== undefined ? Number(tzMinStr) : 0;
    const tzSec = tzSecStr !== undefined ? Number(tzSecStr) : 0;
    if (
      tzHour > 15 ||
      tzMin > 59 ||
      tzSec > 59 ||
      (tzHour === 15 && (tzMin > 0 || tzSec > 0))
    ) {
      return null;
    }
    const sign = tzSignChar === "-" ? -1 : 1;
    offsetSeconds = sign * (tzHour * 3600 + tzMin * 60 + tzSec);
  }

  let micros = 0;
  if (frac.length > 0) {
    micros = Number(frac.slice(0, 6).padEnd(6, "0"));
    if (frac.length > 6) {
      const seventhDigit = Number(frac[6]);
      const hasTrailingNonZero = /[1-9]/.test(frac.slice(7));
      if (
        seventhDigit > 5 ||
        (seventhDigit === 5 && (hasTrailingNonZero || micros % 2 === 1))
      ) {
        micros += 1;
      }
    }
  }

  const utcEpochSeconds =
    BigInt(Math.trunc(date.getTime() / 1000)) - BigInt(offsetSeconds);
  return utcEpochSeconds * BigInt(1_000_000) + BigInt(micros);
}

function unwrapTstzRangeSegment(segment: string): string | null {
  const segmentTrimmed = segment.trim();
  if (segmentTrimmed === "") {
    return "";
  }

  let unquoted = segmentTrimmed;
  if (segmentTrimmed.startsWith('"') || segmentTrimmed.endsWith('"')) {
    if (
      segmentTrimmed.length < 2 ||
      !segmentTrimmed.startsWith('"') ||
      !segmentTrimmed.endsWith('"')
    ) {
      return null;
    }
    unquoted = segmentTrimmed.slice(1, -1).trim();
    if (!unquoted) {
      return null;
    }
  }

  if (unquoted.includes('"') || unquoted.includes("\\")) {
    return null;
  }

  return unquoted;
}

/**
 * Validates a PostgreSQL `tstzrange` pagination cursor and returns the exact
 * PostgREST filter literal for keyset comparisons (`<` and `>=`).
 *
 * Compares bounds at exact PostgreSQL microsecond precision after timezone
 * normalization, rejecting inverted bounds and empty ranges (`[t,t)`, `(t,t]`,
 * `(t,t)`) while accepting valid single-point ranges (`[t,t]`).
 *
 * For open-ended periods with an inclusive lower bound (`[t,)`), anchors the
 * comparison to the point range `["t","t"]` preserving raw sub-millisecond
 * precision. Otherwise, when a concurrent reclassification closes `[t,)` to
 * `[t, t_end)`, PostgreSQL range ordering evaluates `[t, t_end) < [t,)` as
 * true and shifts the cursor row across the boundary.
 */
export function resolveEffectivePeriodCursorAnchor(
  value: unknown,
): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === "empty" || trimmed.length < 3) {
    return null;
  }

  const openBracket = trimmed[0];
  const closeBracket = trimmed[trimmed.length - 1];
  if (
    (openBracket !== "[" && openBracket !== "(") ||
    (closeBracket !== "]" && closeBracket !== ")")
  ) {
    return null;
  }

  const inner = trimmed.slice(1, -1);
  const commaIdx = inner.indexOf(",");
  if (commaIdx === -1 || commaIdx !== inner.lastIndexOf(",")) {
    return null;
  }

  const rawLower = unwrapTstzRangeSegment(inner.slice(0, commaIdx));
  const rawUpper = unwrapTstzRangeSegment(inner.slice(commaIdx + 1));
  if (rawLower === null || rawUpper === null) {
    return null;
  }

  const lowerLowerCase = rawLower.toLowerCase();
  if (
    !rawLower ||
    lowerLowerCase === "infinity" ||
    lowerLowerCase === "-infinity"
  ) {
    return null;
  }

  const lowerUs = parseTimestampMicros(rawLower);
  if (lowerUs === null) {
    return null;
  }

  const upperLowerCase = rawUpper.toLowerCase();
  if (!rawUpper || upperLowerCase === "infinity") {
    return openBracket === "[" ? `["${rawLower}","${rawLower}"]` : trimmed;
  }

  if (upperLowerCase === "-infinity") {
    return null;
  }

  const upperUs = parseTimestampMicros(rawUpper);
  if (upperUs === null || upperUs < lowerUs) {
    return null;
  }

  if (upperUs === lowerUs && (openBracket === "(" || closeBracket === ")")) {
    return null;
  }

  return trimmed;
}

export interface RepositoryEligibilityMeta {
  category: RepositoryCategory | null;
  label: string;
  shortBadge: string;
  rewardNotice: string;
  isRewardEligible: boolean;
}

/**
 * Provides authoritative F11 eligibility wording.
 * - Practice issues NEVER promise VC (R11.2).
 * - Listed issues clarify they are not yet verified for VC.
 * - Verified issues note merge-time eligibility and active policy gates without promising awards.
 */
export function getRepositoryEligibilityMeta(
  category: RepositoryCategory | null,
): RepositoryEligibilityMeta {
  switch (category) {
    case "practice":
      return {
        category: "practice",
        label: "Practice",
        shortBadge: "Learning only · No VC",
        rewardNotice:
          "Practice repository for skill building only. Practice issues never earn VC or contribution awards.",
        isRewardEligible: false,
      };
    case "listed":
      return {
        category: "listed",
        label: "Listed",
        shortBadge: "Community listed · Not yet VC eligible",
        rewardNotice:
          "Community-listed repository. Contributions here cannot earn VC until the repository receives independent verified status.",
        isRewardEligible: false,
      };
    case "verified":
      return {
        category: "verified",
        label: "Verified",
        shortBadge: "Verified · Effective-dated",
        rewardNotice:
          "Verified repository. Eligibility is checked on the PR merge date against approved policies; displaying an issue does not guarantee an award.",
        isRewardEligible: true,
      };
    default:
      return {
        category: null,
        label: "Unclassified",
        shortBadge: "Unclassified · Not eligible",
        rewardNotice:
          "This repository has no active eligibility classification and is not eligible for contribution rewards.",
        isRewardEligible: false,
      };
  }
}

export type DerivedClaimState =
  | "unclaimed"
  | "active_mine"
  | "active_other"
  | "stale_reclaimable"
  | "completed_mine"
  | "completed_other";

export interface IssueClaimSummary {
  id: string;
  issueId: string;
  status: IssueClaimStatus;
  note: string | null;
  claimedAt: string;
  expiresAt: string;
  endedAt: string | null;
  isOwnClaim: boolean;
  isExpiredActive: boolean;
}

/**
 * Selects the current active claim (if any) and the most recently ended
 * completed claim for an issue.
 */
export function selectCurrentIssueClaims<
  T extends {
    status: IssueClaimStatus;
    claimedAt: string;
    endedAt: string | null;
  },
>(claims: T[]): { activeClaim: T | null; completedClaim: T | null } {
  const activeClaim = claims.find((claim) => claim.status === "active") ?? null;
  const completedClaims = claims
    .filter((claim) => claim.status === "completed")
    .sort((left, right) => {
      const leftMs =
        parseTimestampMs(left.endedAt ?? left.claimedAt) ??
        Date.parse(left.endedAt ?? left.claimedAt) ??
        0;
      const rightMs =
        parseTimestampMs(right.endedAt ?? right.claimedAt) ??
        Date.parse(right.endedAt ?? right.claimedAt) ??
        0;
      return rightMs - leftMs;
    });

  return {
    activeClaim,
    completedClaim: completedClaims[0] ?? null,
  };
}

/**
 * Evaluates local claim coordination state for an issue (R11.3).
 * An active claim whose expiresAt <= now is visibly flagged as stale and reclaimable.
 * A completed claim keeps the issue marked finished so it does not read as available.
 */
export function deriveIssueClaimState(
  claim: Pick<IssueClaimSummary, "status" | "expiresAt" | "isOwnClaim"> | null,
  nowMs: number = Date.now(),
): { state: DerivedClaimState; isExpiredActive: boolean } {
  if (!claim) {
    return { state: "unclaimed", isExpiredActive: false };
  }

  if (claim.status === "completed") {
    return {
      state: claim.isOwnClaim ? "completed_mine" : "completed_other",
      isExpiredActive: false,
    };
  }

  if (claim.status !== "active") {
    return { state: "unclaimed", isExpiredActive: false };
  }

  const expiresMs = parseTimestampMs(claim.expiresAt);
  const isExpiredActive = expiresMs !== null && expiresMs <= nowMs;

  if (isExpiredActive) {
    return { state: "stale_reclaimable", isExpiredActive: true };
  }

  return {
    state: claim.isOwnClaim ? "active_mine" : "active_other",
    isExpiredActive: false,
  };
}

export function isIssueAvailableToClaim(issue: {
  status: CuratedIssueStatus;
  claimState: DerivedClaimState;
  repository: Pick<CuratedIssueItem["repository"], "isArchived" | "isDeleted">;
}): boolean {
  if (issue.status !== "open") return false;
  if (issue.repository.isArchived || issue.repository.isDeleted) return false;
  return (
    issue.claimState === "unclaimed" || issue.claimState === "stale_reclaimable"
  );
}

// ============================================================================
// Domain Read Models
// ============================================================================

export interface TrackOption {
  id: string;
  code: string;
  name: string;
}

export interface RepositoryClassificationRecord {
  id: string;
  repositoryId: string;
  category: RepositoryCategory;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  rawEffectivePeriod: string;
  periodState: PeriodState;
  lifecycleStatus: ClassificationLifecycleStatus;
  isRevocation: boolean;
  reason: string;
  endReason: string | null;
  policyVersionId: string | null;
  createdAt: string;
}

export interface RepositoryClassificationState {
  repositoryId: string;
  current: RepositoryClassificationRecord | null;
  scheduled: RepositoryClassificationRecord | null;
  historyCount: number;
  revocationCount: number;
}

export interface RepositoryClassificationHistoryPage {
  repositoryId: string;
  items: RepositoryClassificationRecord[];
  totalCount: number;
  remainingOlderCount: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  nextOffset: number | null;
  nextBeforeEffectivePeriod: string | null;
}

export interface RepositorySummary {
  id: string;
  githubRepoId: number;
  fullName: string;
  htmlUrl: string;
  isArchived: boolean;
  isDeleted: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  currentClassification: RepositoryClassificationRecord | null;
  scheduledClassification: RepositoryClassificationRecord | null;
  historyCount: number;
  revocationCount: number;
}

export interface CuratedIssueItem {
  id: string;
  repositoryId: string;
  githubIssueNumber: number;
  title: string;
  htmlUrl: string;
  trackId: string | null;
  trackName: string | null;
  difficulty: MissionDifficulty | null;
  scopeNotes: string | null;
  setupNotes: string | null;
  acceptanceCriteria: string | null;
  status: CuratedIssueStatus;
  lastCheckedAt: string | null;
  updatedAt: string;
  repository: {
    id: string;
    fullName: string;
    htmlUrl: string;
    isArchived: boolean;
    isDeleted: boolean;
    syncStatus: SyncStatus;
    category: RepositoryCategory | null;
    eligibilityEffectiveFrom: string | null;
  };
  activeClaim: IssueClaimSummary | null;
  completedClaim?: IssueClaimSummary | null;
  claimState: DerivedClaimState;
}

export interface IssueBankData {
  issues: CuratedIssueItem[];
  tracks: TrackOption[];
  repositories: Array<{
    id: string;
    fullName: string;
    category: RepositoryCategory | null;
    isArchived: boolean;
    isDeleted: boolean;
  }>;
  hasActiveMembership: boolean;
  claimPolicy: IssueClaimPolicyState;
  truncated: boolean;
  error?: string;
}

export interface RepositoryGovernancePermissions {
  canAccessW05: boolean;
  canClassifyGlobal: boolean;
  classifiableRepositoryIds: string[];
  canCurateGlobal: boolean;
  curatableTrackIds: string[];
  curatableRepositoryIds: string[];
}

export interface ActiveRoleGrantRef {
  role: Database["public"]["Enums"]["app_role"];
  scope_type: Database["public"]["Enums"]["grant_scope_type"];
  scope_id: string | null;
}

/**
 * Derives UI-facing W05 capability flags from the user's active role grants.
 * Database RLS ("curated issues: curators manage") and public.classify_repository
 * remain the authoritative authorization boundary on every write.
 */
export function deriveW05Permissions(
  activeRoles: ActiveRoleGrantRef[],
): RepositoryGovernancePermissions {
  let canClassifyGlobal = false;
  const classifiableRepoSet = new Set<string>();
  let canCurateGlobal = false;
  const curatableTrackSet = new Set<string>();
  const curatableRepoSet = new Set<string>();

  for (const grant of activeRoles) {
    if (
      grant.role === "platform_admin" ||
      grant.role === "governance" ||
      grant.role === "technical_lead" ||
      grant.role === "verification_lead"
    ) {
      if (grant.scope_type === "global") {
        canClassifyGlobal = true;
      } else if (grant.scope_type === "repository" && grant.scope_id) {
        classifiableRepoSet.add(grant.scope_id);
      }
    }

    if (
      grant.role === "platform_admin" ||
      grant.role === "governance" ||
      grant.role === "track_lead" ||
      grant.role === "technical_lead"
    ) {
      if (grant.scope_type === "global") {
        canCurateGlobal = true;
      } else if (grant.scope_type === "track" && grant.scope_id) {
        curatableTrackSet.add(grant.scope_id);
      } else if (grant.scope_type === "repository" && grant.scope_id) {
        curatableRepoSet.add(grant.scope_id);
      }
    }
  }

  const canAccessW05 =
    canClassifyGlobal ||
    classifiableRepoSet.size > 0 ||
    canCurateGlobal ||
    curatableTrackSet.size > 0 ||
    curatableRepoSet.size > 0;

  return {
    canAccessW05,
    canClassifyGlobal,
    classifiableRepositoryIds: Array.from(classifiableRepoSet),
    canCurateGlobal,
    curatableTrackIds: Array.from(curatableTrackSet),
    curatableRepositoryIds: Array.from(curatableRepoSet),
  };
}

export interface RepositoryGovernanceData {
  repositories: RepositorySummary[];
  issues: CuratedIssueItem[];
  tracks: TrackOption[];
  permissions: RepositoryGovernancePermissions;
  repositoriesTruncated: boolean;
  issuesTruncated: boolean;
  error?: string;
}

// ============================================================================
// Zod v4 Input Validation Schemas (strict — reject unknown fields)
// ============================================================================

/**
 * Client payload for claiming an issue.
 * SECURITY: Never accepts membershipId from the client; the Server Action
 * resolves the caller's active cohort membership strictly server-side.
 */
export const claimIssueInputSchema = z
  .object({
    issueId: z.string().uuid("Invalid issue identifier."),
    note: z
      .string()
      .trim()
      .max(1000, "Coordination note cannot exceed 1,000 characters.")
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .strict();

export type ClaimIssueInput = z.input<typeof claimIssueInputSchema>;

export const releaseIssueClaimInputSchema = z
  .object({
    claimId: z.string().uuid("Invalid claim identifier."),
    status: z.enum(["released", "completed"], {
      message: "Claim status must be 'released' or 'completed'.",
    }),
    note: z
      .string()
      .trim()
      .max(1000, "Coordination note cannot exceed 1,000 characters.")
      .optional()
      .nullable()
      .transform((v) =>
        v === undefined ? undefined : v && v.length > 0 ? v : null,
      ),
  })
  .strict();

export type ReleaseIssueClaimInput = z.input<
  typeof releaseIssueClaimInputSchema
>;

export const classifyRepositoryInputSchema = z
  .object({
    repositoryId: z.string().uuid("Invalid repository identifier."),
    category: z.enum(REPOSITORY_CATEGORIES, {
      message: "Category must be practice, listed, or verified.",
    }),
    reason: z
      .string()
      .trim()
      .min(3, "Provide a clear reason (at least 3 characters).")
      .max(2000, "Reason cannot exceed 2,000 characters."),
    effectiveFrom: z
      .string()
      .datetime({
        offset: true,
        message: "Effective start must be a valid ISO-8601 timestamp.",
      })
      .optional()
      .nullable(),
    policyVersionId: z
      .string()
      .uuid("Invalid policy version identifier.")
      .optional()
      .nullable(),
  })
  .strict();

export type ClassifyRepositoryInput = z.input<
  typeof classifyRepositoryInputSchema
>;

export const INVALID_EFFECTIVE_PERIOD_CURSOR_MESSAGE =
  "Invalid effective period pagination cursor.";

export const repositoryClassificationHistoryInputSchema = z
  .object({
    repositoryId: z.string().uuid("Invalid repository identifier."),
    limit: z
      .number()
      .int("History page size must be a whole number.")
      .min(1, "History page size must be at least 1.")
      .max(
        REPOSITORY_HISTORY_MAX_PAGE_SIZE,
        `History page size cannot exceed ${REPOSITORY_HISTORY_MAX_PAGE_SIZE}.`,
      )
      .optional()
      .default(REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE),
    /** Ignored when `beforeEffectivePeriod` is supplied; cursor metadata derives from DB counts. */
    offset: z
      .number()
      .int("History offset must be a whole number.")
      .min(0, "History offset cannot be negative.")
      .max(100000, "History offset exceeds supported pagination range.")
      .optional()
      .default(0),
    beforeEffectivePeriod: z
      .string()
      .trim()
      .refine((val) => resolveEffectivePeriodCursorAnchor(val) !== null, {
        message: INVALID_EFFECTIVE_PERIOD_CURSOR_MESSAGE,
      })
      .optional()
      .nullable(),
  })
  .strict();

export type RepositoryClassificationHistoryInput = z.input<
  typeof repositoryClassificationHistoryInputSchema
>;

export const upsertCuratedIssueInputSchema = z
  .object({
    id: z.string().uuid("Invalid curated issue identifier.").optional(),
    repositoryId: z.string().uuid("Select a registered repository."),
    githubIssueNumber: z
      .number()
      .int("GitHub issue number must be a whole number.")
      .positive("GitHub issue number must be greater than zero."),
    title: z
      .string()
      .trim()
      .min(1, "Title is required.")
      .max(300, "Title cannot exceed 300 characters."),
    htmlUrl: z.string().trim().refine(isValidGitHubIssueUrl, {
      message:
        "Provide a valid HTTPS GitHub issue URL (https://github.com/owner/repo/issues/123).",
    }),
    trackId: z.string().uuid("Invalid track identifier.").nullable().optional(),
    difficulty: z
      .enum(MISSION_DIFFICULTIES, {
        message: "Difficulty must be foundation, standard, or stretch.",
      })
      .nullable()
      .optional(),
    scopeNotes: z
      .string()
      .trim()
      .max(10000, "Scope notes cannot exceed 10,000 characters.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    setupNotes: z
      .string()
      .trim()
      .max(10000, "Setup notes cannot exceed 10,000 characters.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    acceptanceCriteria: z
      .string()
      .trim()
      .max(10000, "Acceptance criteria cannot exceed 10,000 characters.")
      .nullable()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    status: z.enum(CURATED_ISSUE_STATUSES, {
      message: "Status must be open, closed, or stale.",
    }),
  })
  .strict();

export type UpsertCuratedIssueInput = z.input<
  typeof upsertCuratedIssueInputSchema
>;

// ============================================================================
// Postgres / RPC Error Mapping (Safe Client Messages — Never Leak SQL)
// ============================================================================

export interface DbErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

const NORMALIZED_INVALID_CURSOR_SENTINEL =
  INVALID_EFFECTIVE_PERIOD_CURSOR_MESSAGE.toLowerCase();
const NORMALIZED_INVALID_CURSOR_SENTINEL_NO_DOT =
  NORMALIZED_INVALID_CURSOR_SENTINEL.replace(/\.$/, "");

export function mapContributionDbError(error: DbErrorLike): {
  code: ActionErrorCode;
  message: string;
} {
  const pgCode =
    typeof error?.code === "string" ? error.code.trim().toUpperCase() : "";
  const msg = typeof error?.message === "string" ? error.message : "";
  const lower = msg.toLowerCase();
  const trimmedLower = lower.trim();

  // Application-generated invalid pagination cursor ONLY (never map unrelated PG 22P02)
  if (
    (pgCode === "22P02" || pgCode === "") &&
    (trimmedLower === NORMALIZED_INVALID_CURSOR_SENTINEL ||
      trimmedLower === NORMALIZED_INVALID_CURSOR_SENTINEL_NO_DOT)
  ) {
    return {
      code: "validation_error",
      message: "Invalid pagination cursor.",
    };
  }

  // Any other PostgreSQL 22P02 (invalid_text_representation) must never be
  // misclassified as a cursor error or accidentally match domain/RLS text rules.
  if (pgCode === "22P02") {
    return {
      code: "internal_error",
      message: "The operation could not be completed. Please try again.",
    };
  }

  // Curated issue identity immutability trigger (must run before generic checks)
  if (
    lower.includes("curated issue repository and issue number are immutable")
  ) {
    return {
      code: "validation_error",
      message:
        "Repository and issue number cannot change for an existing curated issue.",
    };
  }

  // Issue claims policy gate ONLY (never misclassify unrelated policy decisions)
  if (
    lower.includes("blocked: no approved issue_claims policy") ||
    lower.includes("blocked: policy value claim_days") ||
    lower.includes("issue_claims.claim_days must be a positive integer")
  ) {
    return {
      code: "policy_blocked",
      message:
        "Issue claiming is currently paused until Governance approves a valid issue claim duration policy (issue_claims).",
    };
  }

  // Authorization / RLS / Immutability guard denials
  if (pgCode === "42501" || lower.includes("row-level security")) {
    if (lower.includes("own membership")) {
      return {
        code: "forbidden",
        message: "Claims can only be created from your own active membership.",
      };
    }
    if (lower.includes("immutable") || lower.includes("server-managed")) {
      return {
        code: "forbidden",
        message: "Claim identity and timing fields cannot be modified.",
      };
    }
    return {
      code: "forbidden",
      message:
        "You do not hold the required scoped role grant or membership permission for this action.",
    };
  }

  // Concurrency / unique conflicts
  if (pgCode === "23505") {
    if (lower.includes("issue_claims_one_active_idx")) {
      return {
        code: "conflict",
        message:
          "This issue already has an active claim from another member. Pick another open issue or wait until the current claim expires.",
      };
    }
    if (lower.includes("curated_issues_key")) {
      return {
        code: "conflict",
        message:
          "That GitHub issue number is already curated for this repository.",
      };
    }
    return {
      code: "conflict",
      message: "This record conflicts with an existing entry.",
    };
  }

  // Domain validation & state transition guards from RPCs/triggers
  if (lower.includes("archived repository")) {
    return {
      code: "conflict",
      message:
        "This issue belongs to an archived repository and cannot be claimed.",
    };
  }

  if (lower.includes("deleted repository")) {
    return {
      code: "conflict",
      message:
        "This issue belongs to a deleted repository and cannot be claimed.",
    };
  }

  if (lower.includes("changed repository during claim")) {
    return {
      code: "conflict",
      message:
        "This issue changed repository while claiming. Refresh the issue bank and try again.",
    };
  }

  if (lower.includes("is not open")) {
    return {
      code: "conflict",
      message: "Only open issues can be claimed.",
    };
  }

  if (lower.includes("only active members can claim")) {
    return {
      code: "forbidden",
      message: "Only active cohort members can claim issues.",
    };
  }

  if (
    lower.includes("cannot start retroactively") ||
    lower.includes("cannot end retroactively")
  ) {
    return {
      code: "validation_error",
      message:
        "Repository eligibility dates cannot be retroactive. Choose the current time or a future effective timestamp.",
    };
  }

  if (lower.includes("repository is already")) {
    return {
      code: "conflict",
      message: "The repository is already classified under that category.",
    };
  }

  if (pgCode === "23503") {
    return {
      code: "not_found",
      message: "The referenced repository, track, or issue could not be found.",
    };
  }

  return {
    code: "internal_error",
    message: "The operation could not be completed. Please try again.",
  };
}

export function flattenZodErrors(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = [];
    }
    fieldErrors[key].push(issue.message);
  }
  return fieldErrors;
}

export const ISSUE_TRACK_UNTRACKED = "untracked";

export function matchesTrackFilter(
  issueTrackId: string | null,
  trackFilter: string,
): boolean {
  if (trackFilter === "all") return true;
  if (trackFilter === ISSUE_TRACK_UNTRACKED) return issueTrackId === null;
  return issueTrackId === trackFilter;
}

export function getIssueTrackBadgeLabel(trackName: string | null): string {
  const trimmed = trackName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : "General (no track)";
}

export const CLAIM_AVAILABILITY_FILTERS = [
  "all",
  "open_available",
  "my_claims",
  "stale_reclaimable",
  "closed_or_stale",
] as const;

export type ClaimAvailabilityFilter =
  (typeof CLAIM_AVAILABILITY_FILTERS)[number];

export function parseIssueStatusFilter(
  raw: string | string[] | undefined,
): ClaimAvailabilityFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (
    value &&
    (CLAIM_AVAILABILITY_FILTERS as readonly string[]).includes(value)
  ) {
    return value as ClaimAvailabilityFilter;
  }
  return "open_available";
}
