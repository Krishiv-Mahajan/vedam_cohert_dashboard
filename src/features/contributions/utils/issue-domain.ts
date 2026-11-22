import type { Database } from "@/types/database";

export type RepositoryCategory =
  Database["public"]["Enums"]["repository_category"];

export type PeriodState = "scheduled" | "current" | "historical";

export type ClassificationLifecycleStatus =
  | "current"
  | "current_revocation_scheduled"
  | "scheduled"
  | "revoked"
  | "expired";

export const ISSUE_BANK_LIMIT = 100;
export const GOVERNANCE_REPOSITORY_LIMIT = 100;
export const GOVERNANCE_ISSUE_LIMIT = 100;
export const CLASSIFICATION_STATE_BATCH_SIZE = 200;
export const REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE = 20;
export const REPOSITORY_HISTORY_MAX_PAGE_SIZE = 50;
export const TRACK_LIMIT = 100;

const GITHUB_ISSUE_PATH_RE =
  /^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/([1-9]\d*)\/?$/;

const UTC_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Parses an unknown timestamp value safely into epoch milliseconds.
 * Returns null for missing, empty, or malformed values.
 */
export function parseTimestampMs(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const ms = Date.parse(trimmed);
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

/**
 * Formats an ISO timestamp deterministically in UTC with explicit timezone label,
 * e.g. `22 Nov 2026, 10:00 UTC`. Avoids locale/ICU SSR hydration variance.
 */
export function formatEligibilityDate(iso: string | null | undefined): string {
  const ms = parseTimestampMs(iso);
  if (ms === null) return "Not dated";
  const d = new Date(ms);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = UTC_MONTHS[d.getUTCMonth()];
  const year = d.getUTCFullYear();
  const hours = String(d.getUTCHours()).padStart(2, "0");
  const minutes = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day} ${month} ${year}, ${hours}:${minutes} UTC`;
}

/**
 * Evaluates a half-open effective period `[start, end)` against `nowMs`,
 * matching PostgreSQL `tstzrange` containment semantics.
 */
export function getPeriodState(
  startIso: string | null | undefined,
  endIso: string | null | undefined,
  nowMs: number = Date.now(),
): PeriodState {
  const startMs = parseTimestampMs(startIso);
  if (startMs === null) return "historical";
  if (startMs > nowMs) return "scheduled";

  if (endIso !== null && endIso !== undefined && endIso.trim() !== "") {
    const endMs = parseTimestampMs(endIso);
    if (endMs === null || nowMs >= endMs) {
      return "historical";
    }
  }

  return "current";
}

/**
 * Resolves the currently active classification (if any) and the earliest
 * upcoming scheduled classification from effective-dated classification records.
 * Future-dated periods never promote to `current` before their start timestamp.
 */
export function resolveClassificationTimeline<
  T extends {
    effectiveStart: string | null;
    effectiveEnd: string | null;
  },
>(
  records: T[],
  nowMs: number = Date.now(),
): { current: T | null; scheduled: T | null } {
  let current: T | null = null;
  let currentStartMs = -Infinity;

  let scheduled: T | null = null;
  let earliestScheduledStartMs = Infinity;

  for (const record of records) {
    const startMs = parseTimestampMs(record.effectiveStart);
    if (startMs === null) continue;

    const state = getPeriodState(
      record.effectiveStart,
      record.effectiveEnd,
      nowMs,
    );

    if (state === "current" && startMs >= currentStartMs) {
      current = record;
      currentStartMs = startMs;
    } else if (state === "scheduled" && startMs < earliestScheduledStartMs) {
      scheduled = record;
      earliestScheduledStartMs = startMs;
    }
  }

  return { current, scheduled };
}

export type IssueClaimPolicyState =
  | { status: "active"; claimDays: number }
  | {
      status:
        | "missing_policy"
        | "no_effective_version"
        | "unresolved"
        | "invalid_value"
        | "query_error";
    };

export interface PolicyVersionLike {
  status: string;
  config: unknown;
  unresolved_keys?: string[] | null;
  effective_from?: string | null;
  effective_to?: string | null;
}

export interface IssueClaimsPolicyInput {
  error: boolean;
  policy: {
    policy_versions?: PolicyVersionLike[] | null;
  } | null;
}

/**
 * Mirrors PostgreSQL `private.active_policy_version('issue_claims', p_at)`
 * and `private.resolve_issue_claim_days(p_at)` using numeric epoch checks.
 *
 * Both `approved` and `superseded` versions are effective while `nowMs` sits
 * within `[effective_from, effective_to)`.
 */
export function evaluateIssueClaimPolicy(
  input: IssueClaimsPolicyInput,
  nowMs: number = Date.now(),
): IssueClaimPolicyState {
  if (input.error) {
    return { status: "query_error" };
  }

  if (!input.policy) {
    return { status: "missing_policy" };
  }

  const versions = Array.isArray(input.policy.policy_versions)
    ? input.policy.policy_versions
    : [];

  let activeVersion: PolicyVersionLike | null = null;
  let latestEffectiveFromMs = -Infinity;

  for (const version of versions) {
    if (version.status !== "approved" && version.status !== "superseded") {
      continue;
    }

    const fromMs = parseTimestampMs(version.effective_from);
    if (fromMs === null || fromMs > nowMs) {
      continue;
    }

    if (
      version.effective_to !== null &&
      version.effective_to !== undefined &&
      version.effective_to.trim() !== ""
    ) {
      const toMs = parseTimestampMs(version.effective_to);
      if (toMs === null || nowMs >= toMs) {
        continue;
      }
    }

    if (fromMs >= latestEffectiveFromMs) {
      activeVersion = version;
      latestEffectiveFromMs = fromMs;
    }
  }

  if (!activeVersion) {
    return { status: "no_effective_version" };
  }

  const unresolved = Array.isArray(activeVersion.unresolved_keys)
    ? activeVersion.unresolved_keys
    : [];
  const isUnresolved = unresolved.some(
    (key) => key === "claim_days" || "claim_days".startsWith(`${key}.`),
  );
  if (isUnresolved) {
    return { status: "unresolved" };
  }

  if (
    !activeVersion.config ||
    typeof activeVersion.config !== "object" ||
    Array.isArray(activeVersion.config)
  ) {
    return { status: "invalid_value" };
  }

  const rawDays = (activeVersion.config as Record<string, unknown>).claim_days;
  if (
    typeof rawDays !== "number" ||
    !Number.isInteger(rawDays) ||
    rawDays <= 0 ||
    rawDays > 2147483647
  ) {
    return { status: "invalid_value" };
  }

  return { status: "active", claimDays: rawDays };
}

/**
 * Validates that an external GitHub URL uses HTTPS on github.com without
 * embedded credentials. Used on read-side link rendering as defense in depth.
 */
export function safeGitHubUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== "github.com" && host !== "www.github.com") return null;
    if (!parsed.pathname || parsed.pathname === "/") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates that an upstream issue link is strictly an HTTPS GitHub issue URL.
 * Rejects javascript:, http:, PR URLs, and non-GitHub hosts.
 */
export function isValidGitHubIssueUrl(raw: string): boolean {
  const safe = safeGitHubUrl(raw);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    return GITHUB_ISSUE_PATH_RE.test(parsed.pathname);
  } catch {
    return false;
  }
}

/**
 * Verifies that an upstream GitHub issue URL matches the selected repository's
 * `owner/repo` full_name and expected GitHub issue number.
 */
export function doesIssueUrlMatchRepository(
  url: string,
  repoFullName: string,
  issueNumber: number,
): boolean {
  if (!Number.isInteger(issueNumber) || issueNumber <= 0) return false;
  const safe = safeGitHubUrl(url);
  if (!safe) return false;

  try {
    const parsed = new URL(safe);
    const match = GITHUB_ISSUE_PATH_RE.exec(parsed.pathname);
    if (!match) return false;
    const [, owner, repo, numberStr] = match;
    const urlRepo = `${owner}/${repo}`.toLowerCase();
    const expectedRepo = repoFullName.trim().toLowerCase();
    return urlRepo === expectedRepo && numberStr === String(issueNumber);
  } catch {
    return false;
  }
}

/**
 * Classifies a repository eligibility record into its exact temporal and
 * governance lifecycle status:
 * - `current`: active at evaluation time, not marked for revocation
 * - `current_revocation_scheduled`: currently active verified period with a
 *   future end timestamp marked as a revocation
 * - `scheduled`: effective start is strictly in the future
 * - `revoked`: ended in the past with `isRevocation = true`
 * - `expired`: ended in the past without revocation
 */
export function getClassificationLifecycleStatus(
  periodState: PeriodState,
  isRevocation: boolean,
): ClassificationLifecycleStatus {
  if (periodState === "scheduled") return "scheduled";
  if (periodState === "current") {
    return isRevocation ? "current_revocation_scheduled" : "current";
  }
  return isRevocation ? "revoked" : "expired";
}

/**
 * Splits an array into fixed-size chunks for safe batched RPC queries.
 */
export function chunkArray<T>(items: readonly T[], batchSize: number): T[][] {
  if (items.length === 0 || batchSize <= 0) return [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    chunks.push(items.slice(i, i + batchSize));
  }
  return chunks;
}

/**
 * Slices a `limit + 1` fetched array down to `limit` and reports whether
 * additional rows exist beyond the page bound.
 */
export function takeBounded<T>(
  rows: T[] | null | undefined,
  limit: number,
): { items: T[]; hasMore: boolean } {
  if (!rows || limit <= 0) {
    return {
      items: [],
      hasMore: Boolean(rows && rows.length > 0 && limit > 0),
    };
  }
  if (rows.length > limit) {
    return { items: rows.slice(0, limit), hasMore: true };
  }
  return { items: rows, hasMore: false };
}
