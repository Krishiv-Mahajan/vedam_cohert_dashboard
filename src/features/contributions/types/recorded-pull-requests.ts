import type { ClaimPullRequestState, ContributionClaimStatus } from "./claims";

/**
 * The pull requests a member has recorded (F12 / S09).
 *
 * Recording a pull request writes `pull_requests`; a claim is a separate row in
 * `contribution_claims` that a member files afterwards. So a member can hold a
 * recorded pull request with no claim, and until this listing existed there was
 * no page that showed it. These types carry the two facts the page needs: where
 * the pull request stands, and whether a claim has been filed for it.
 *
 * Nothing here decides anything. The row policies on both tables already limit
 * the rows to the caller, and the mapper only converts column names.
 */
export interface RecordedPullRequest {
  id: string;
  number: number;
  title: string;
  htmlUrl: string;
  state: ClaimPullRequestState;
  mergedAt: string | null;
  repositoryName: string;
  claimStatus: ContributionClaimStatus | null;
}

/**
 * The shape the select returns. A claim embeds as an object because
 * `pull_request_id` is unique on `contribution_claims`, but PostgREST also
 * answers an array for a to-one embed in some versions, so both are accepted
 * and flattened in one place.
 */
export interface RecordedPullRequestRowInput {
  id: string;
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

export function mapRecordedPullRequest(
  row: RecordedPullRequestRowInput,
): RecordedPullRequest {
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    htmlUrl: row.html_url,
    state: row.state,
    mergedAt: row.merged_at,
    repositoryName: row.repositories?.full_name ?? "Unknown repository",
    claimStatus: pickClaimStatus(row.contribution_claims),
  };
}
