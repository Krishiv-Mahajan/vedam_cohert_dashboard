import type { Database } from "@/types/database";
import {
  evaluateEligibilityPreview,
  type RepositoryClassificationWindow,
} from "./recorded-pull-requests";

/**
 * Types and pure helpers for the member's own contribution claims (F12 / S09).
 * Nothing here changes a claim; this is a read surface.
 */

export type ContributionClaimStatus =
  Database["public"]["Enums"]["contribution_claim_status"];
export type ClaimPullRequestState =
  Database["public"]["Enums"]["pull_request_state"];

export const CLAIM_STATUS_LABELS: Record<ContributionClaimStatus, string> = {
  tracking: "Tracking",
  submitted: "Submitted",
  evidence_checks: "Evidence checks",
  in_review: "In review",
  awaiting_signoff: "Awaiting sign-off",
  approved: "Approved",
  needs_evidence: "Needs evidence",
  held: "On hold",
  declined: "Declined",
  withdrawn: "Withdrawn",
};

export type ClaimStatusTone =
  "neutral" | "progress" | "positive" | "warning" | "negative";

export const CLAIM_STATUS_TONES: Record<
  ContributionClaimStatus,
  ClaimStatusTone
> = {
  tracking: "neutral",
  submitted: "progress",
  evidence_checks: "progress",
  in_review: "progress",
  awaiting_signoff: "progress",
  approved: "positive",
  needs_evidence: "warning",
  held: "warning",
  declined: "negative",
  withdrawn: "neutral",
};

const CLOSED_CLAIM_STATUSES: ContributionClaimStatus[] = [
  "approved",
  "declined",
  "withdrawn",
];

export function describeClaimStatus(status: ContributionClaimStatus): string {
  return CLAIM_STATUS_LABELS[status] ?? "Unknown status";
}

export function getClaimStatusTone(
  status: ContributionClaimStatus,
): ClaimStatusTone {
  return CLAIM_STATUS_TONES[status] ?? "neutral";
}

export function isClaimOpen(status: ContributionClaimStatus): boolean {
  return !CLOSED_CLAIM_STATUSES.includes(status);
}

export interface ContributionClaimCounts {
  total: number;
  approved: number;
  active: number;
}

/**
 * Award-ineligible claims (expected award: 0 XP / 0 VC) do not count as
 * contributions on the dashboard. An approved claim always counts.
 */
export function isAwardEligibleClaim(
  claim: Pick<MyClaim, "status" | "expectedAward">,
): boolean {
  return claim.status === "approved" || claim.expectedAward !== "zero";
}

export function summarizeClaimCounts(
  claims: ReadonlyArray<Pick<MyClaim, "status" | "expectedAward">>,
): ContributionClaimCounts {
  let total = 0;
  let approved = 0;
  let active = 0;

  for (const claim of claims) {
    if (!isAwardEligibleClaim(claim)) {
      continue;
    }
    total++;
    if (claim.status === "approved") {
      approved++;
    } else if (isClaimOpen(claim.status)) {
      active++;
    }
  }

  return { total, approved, active };
}

export interface ClaimTimelineEntry {
  id: string;
  toStatus: ContributionClaimStatus;
  label: string;
  createdAt: string;
  explanation: string | null;
}

export interface ClaimTimelineEventInput {
  id: string;
  toStatus: ContributionClaimStatus;
  createdAt: string;
  explanation?: string | null;
}

/** Oldest first, so the newest state reads at the bottom of the list. */
export function sortTimeline(
  events: ClaimTimelineEventInput[],
): ClaimTimelineEventInput[] {
  return [...events].sort((left, right) => {
    const delta = Date.parse(left.createdAt) - Date.parse(right.createdAt);
    if (Number.isNaN(delta) || delta === 0) {
      return left.id.localeCompare(right.id);
    }
    return delta;
  });
}

export function buildTimeline(
  events: ClaimTimelineEventInput[],
): ClaimTimelineEntry[] {
  return sortTimeline(events).map((event) => ({
    id: event.id,
    toStatus: event.toStatus,
    label: describeClaimStatus(event.toStatus),
    createdAt: event.createdAt,
    explanation: event.explanation?.trim() ? event.explanation.trim() : null,
  }));
}

export interface MyClaimPullRequest {
  number: number;
  title: string;
  htmlUrl: string | null;
  state: ClaimPullRequestState;
}

/**
 * Links are stored and rendered as hrefs, so a URL is kept only when it is
 * https with no credentials embedded in it. A `javascript:`, `data:` or plain
 * http value is dropped rather than handed to the browser, and so is
 * `https://user:pass@host/...`, which would send a credential from a link the
 * member only meant to click.
 */
export function asSafeHttpsUrl(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:") {
      return null;
    }
    if (url.username.length > 0 || url.password.length > 0) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeOptionalNote(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Splits a stored `contribution_claims.issue_context` value into an optional
 * safe HTTPS linked issue URL (when written as `Issue: <url>`) and the
 * remaining plain-text summary. Unsafe URLs are never returned as links and
 * stay in `summary` as plain text.
 */
export function parseClaimIssueContext(value: string | null | undefined): {
  linkedIssueUrl: string | null;
  summary: string | null;
} {
  const trimmed = normalizeOptionalNote(value);
  if (!trimmed) {
    return { linkedIssueUrl: null, summary: null };
  }

  const match = trimmed.match(/^Issue:\s*([^\r\n]+)(?:[\r\n]+([\s\S]*))?$/i);
  if (!match) {
    return { linkedIssueUrl: null, summary: trimmed };
  }

  const safeUrl = asSafeHttpsUrl(match[1]);
  if (!safeUrl) {
    return { linkedIssueUrl: null, summary: trimmed };
  }

  return {
    linkedIssueUrl: safeUrl,
    summary: normalizeOptionalNote(match[2]),
  };
}

export interface MyClaim {
  id: string;
  status: ContributionClaimStatus;
  statusLabel: string;
  statusTone: ClaimStatusTone;
  isOpen: boolean;
  createdAt: string;
  submittedAt: string | null;
  issueTitle: string | null;
  issueUrl: string | null;
  submittedIssueUrl: string | null;
  issueContextSummary: string | null;
  testNotes: string | null;
  attributionNotes: string | null;
  pullRequest: MyClaimPullRequest | null;
  pullRequestUnavailable: boolean;
  expectedAward: "eligible" | "zero" | null;
  explanation: string | null;
  timeline: ClaimTimelineEntry[];
}

/**
 * A claim can only exist when the claimant's GitHub account is an author of the
 * pull request, so this normally resolves. When it does not, the page says so
 * plainly instead of showing a blank row: the pull request row is readable only
 * by its author or by contribution staff.
 */
export function resolvePullRequestDisplay(claim: {
  pullRequest: MyClaimPullRequest | null;
  pullRequestId: string | null;
}): { pullRequest: MyClaimPullRequest | null; unavailable: boolean } {
  if (claim.pullRequest) {
    return { pullRequest: claim.pullRequest, unavailable: false };
  }
  return { pullRequest: null, unavailable: claim.pullRequestId !== null };
}

export const CONTRIBUTION_TIME_ZONE = "Asia/Kolkata";
export const CONTRIBUTION_TIME_ZONE_LABEL =
  "Times shown in India Standard Time.";

export function formatContributionDate(value: string | number | null): string {
  if (value === null || value === "") {
    return "";
  }
  const parsed = typeof value === "number" ? value : Date.parse(value);
  if (Number.isNaN(parsed)) {
    return String(value);
  }
  return new Date(parsed).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: CONTRIBUTION_TIME_ZONE,
  });
}

export function formatClaimSubmissionLine(submittedAt: string | null): string {
  if (!submittedAt) {
    return "Not submitted yet";
  }
  return `Submitted ${formatContributionDate(submittedAt)}`;
}

export function describePullRequestState(state: ClaimPullRequestState): string {
  if (state === "merged") {
    return "Merged";
  }
  return state === "closed" ? "Closed, not merged" : "Open";
}

/**
 * The shape Supabase returns for the claim select. Column names stay in
 * snake_case here, because that is what the select string asks for; the mapper
 * below is the single place that converts them, so a rename cannot quietly
 * leave the timeline blank.
 */
export interface ClaimRowInput {
  id: string;
  status: ContributionClaimStatus;
  submitted_at: string | null;
  created_at: string;
  safe_explanation: string | null;
  issue_context?: string | null;
  test_notes?: string | null;
  attribution_notes?: string | null;
  pull_request_id: string | null;
  curated_issues: { title: string | null; html_url: string | null } | null;
  pull_requests: {
    repository_id?: string | null;
    number: number;
    title: string;
    html_url: string;
    state: ClaimPullRequestState;
    merged_at?: string | null;
  } | null;
  claim_status_events: Array<{
    id: string;
    to_status: ContributionClaimStatus;
    safe_explanation: string | null;
    created_at: string;
  }> | null;
}

export function mapClaimRow(
  row: ClaimRowInput,
  classifications?: RepositoryClassificationWindow[],
): MyClaim {
  const pullRequest: MyClaimPullRequest | null = row.pull_requests
    ? {
        number: row.pull_requests.number,
        title: row.pull_requests.title,
        htmlUrl: asSafeHttpsUrl(row.pull_requests.html_url),
        state: row.pull_requests.state,
      }
    : null;

  const expectedAward =
    row.pull_requests && classifications !== undefined
      ? evaluateEligibilityPreview(
          {
            state: row.pull_requests.state,
            merged_at: row.pull_requests.merged_at ?? null,
          },
          classifications,
        ).expectedAward
      : null;

  const pullRequestDisplay = resolvePullRequestDisplay({
    pullRequest,
    pullRequestId: row.pull_request_id,
  });

  const timeline = buildTimeline(
    (row.claim_status_events ?? []).map((event) => ({
      id: event.id,
      toStatus: event.to_status,
      createdAt: event.created_at,
      explanation: event.safe_explanation,
    })),
  );

  const parsedContext = parseClaimIssueContext(row.issue_context);

  return {
    id: row.id,
    status: row.status,
    statusLabel: describeClaimStatus(row.status),
    statusTone: getClaimStatusTone(row.status),
    isOpen: isClaimOpen(row.status),
    createdAt: row.created_at,
    submittedAt: row.submitted_at,
    issueTitle: row.curated_issues?.title ?? null,
    issueUrl: asSafeHttpsUrl(row.curated_issues?.html_url ?? null),
    submittedIssueUrl: parsedContext.linkedIssueUrl,
    issueContextSummary: parsedContext.summary,
    testNotes: normalizeOptionalNote(row.test_notes),
    attributionNotes: normalizeOptionalNote(row.attribution_notes),
    pullRequest: pullRequestDisplay.pullRequest,
    pullRequestUnavailable: pullRequestDisplay.unavailable,
    expectedAward,
    explanation: row.safe_explanation?.trim()
      ? row.safe_explanation.trim()
      : null,
    timeline,
  };
}
