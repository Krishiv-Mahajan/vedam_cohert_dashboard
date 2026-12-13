import { createClient } from "@/lib/supabase/server";
import {
  buildTimeline,
  describeClaimStatus,
  getClaimStatusTone,
  isClaimOpen,
  resolvePullRequestDisplay,
  type ClaimPullRequestState,
  type ClaimTimelineEventInput,
  type ContributionClaimStatus,
  type MyClaim,
  type MyClaimPullRequest,
} from "../types/claims";

export interface MyClaimsResult {
  claims: MyClaim[];
  error: string | null;
}

interface ClaimRow {
  id: string;
  status: ContributionClaimStatus;
  submitted_at: string | null;
  created_at: string;
  safe_explanation: string | null;
  pull_request_id: string | null;
  curated_issues: { title: string | null; html_url: string | null } | null;
  pull_requests: {
    number: number;
    title: string;
    html_url: string;
    state: ClaimPullRequestState;
  } | null;
  claim_status_events: ClaimTimelineEventInput[] | null;
}

/**
 * The member's own claims (F12 / S09). The row policies already limit this to
 * the claimant, so the membership filter here is for a cheap, explicit scope
 * rather than for security.
 *
 * Tier is not read here on purpose: claim_decisions is readable by contribution
 * staff only, so the member sees the decision through the claim status and its
 * safe explanation.
 */
export async function getMyClaims(): Promise<MyClaimsResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { claims: [], error: "Sign in to see your contributions." };
  }

  const { data: memberships, error: membershipError } = await supabase
    .from("cohort_memberships")
    .select("id")
    .eq("user_id", user.id);

  if (membershipError) {
    return {
      claims: [],
      error: "Could not load your cohort membership just now.",
    };
  }

  const membershipIds = (memberships ?? []).map((row) => row.id);
  if (membershipIds.length === 0) {
    return { claims: [], error: null };
  }

  const { data, error } = await supabase
    .from("contribution_claims")
    .select(
      `
      id,
      status,
      submitted_at,
      created_at,
      safe_explanation,
      pull_request_id,
      curated_issues ( title, html_url ),
      pull_requests ( number, title, html_url, state ),
      claim_status_events ( id, to_status, safe_explanation, created_at )
    `,
    )
    .in("claimant_membership_id", membershipIds)
    .order("created_at", { ascending: false });

  if (error) {
    return { claims: [], error: "Could not load your contributions just now." };
  }

  const rows = (data ?? []) as unknown as ClaimRow[];

  const claims: MyClaim[] = rows.map((row) => {
    const pullRequest: MyClaimPullRequest | null = row.pull_requests
      ? {
          number: row.pull_requests.number,
          title: row.pull_requests.title,
          htmlUrl: row.pull_requests.html_url,
          state: row.pull_requests.state,
        }
      : null;

    const pullRequestDisplay = resolvePullRequestDisplay({
      pullRequest,
      pullRequestId: row.pull_request_id,
    });

    const timeline = buildTimeline(
      (row.claim_status_events ?? []).map((event) => ({
        id: event.id,
        toStatus: event.toStatus,
        createdAt: event.createdAt,
        explanation: event.explanation,
      })),
    );

    return {
      id: row.id,
      status: row.status,
      statusLabel: describeClaimStatus(row.status),
      statusTone: getClaimStatusTone(row.status),
      isOpen: isClaimOpen(row.status),
      createdAt: row.created_at,
      submittedAt: row.submitted_at,
      issueTitle: row.curated_issues?.title ?? null,
      issueUrl: row.curated_issues?.html_url ?? null,
      pullRequest: pullRequestDisplay.pullRequest,
      pullRequestUnavailable: pullRequestDisplay.unavailable,
      explanation: row.safe_explanation?.trim()
        ? row.safe_explanation.trim()
        : null,
      timeline,
    };
  });

  return { claims, error: null };
}
