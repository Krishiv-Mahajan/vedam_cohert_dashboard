// Types, Schemas & Domain Helpers
export * from "./types/issues";
export * from "./utils/issue-domain";

// Server Queries (RLS-enforced)
export {
  getCuratedIssues,
  getCuratedIssuesWithClient,
} from "./queries/get-curated-issues";
export {
  getRepositoriesGovernance,
  getRepositoriesGovernanceWithClient,
} from "./queries/get-repositories-governance";
export {
  getRepositoryClassificationHistory,
  getRepositoryClassificationStates,
} from "./queries/get-repository-classifications";

// My Contributions (F12 / S09)
export {
  CLAIM_STATUS_LABELS,
  CLAIM_STATUS_TONES,
  CONTRIBUTION_TIME_ZONE,
  CONTRIBUTION_TIME_ZONE_LABEL,
  buildTimeline,
  describeClaimStatus,
  describePullRequestState,
  formatClaimSubmissionLine,
  formatContributionDate,
  getClaimStatusTone,
  isAwardEligibleClaim,
  isClaimOpen,
  normalizeOptionalNote,
  parseClaimIssueContext,
  resolvePullRequestDisplay,
  sortTimeline,
  summarizeClaimCounts,
  type ClaimStatusTone,
  type ClaimTimelineEntry,
  type ClaimTimelineEventInput,
  type ClaimPullRequestState,
  type ContributionClaimCounts,
  type ContributionClaimStatus,
  type MyClaim,
  type MyClaimPullRequest,
} from "./types/claims";
export {
  LINKED_ISSUE_URL_ERROR,
  LINKED_ISSUE_URL_MAX_LENGTH,
  parseFileContributionClaimInput,
  parseLinkedGitHubIssueUrl,
  type ParsedFileContributionClaimInput,
} from "./utils/claim-submission";
export { getMyClaims, type MyClaimsResult } from "./queries/get-my-claims";
export { ContributionList } from "./components/contribution-list";

// Recorded pull requests (F12 / S09)
export {
  mapRecordedPullRequest,
  pickClaimStatus,
  type RecordedPullRequest,
  type RecordedPullRequestRowInput,
} from "./types/recorded-pull-requests";
export {
  getMyRecordedPullRequests,
  type MyRecordedPullRequestsResult,
} from "./queries/get-my-recorded-pull-requests";
export { RecordedPullRequestList } from "./components/recorded-pull-request-list";

// Server Actions
export {
  claimIssueAction,
  type ClaimIssueResultData,
} from "./actions/claim-issue";
export {
  releaseIssueClaimAction,
  type ReleaseIssueClaimResultData,
} from "./actions/release-issue-claim";
export {
  classifyRepositoryAction,
  type ClassifyRepositoryResultData,
} from "./actions/classify-repository";
export { getRepositoryClassificationHistoryAction } from "./actions/get-repository-classification-history";
export {
  upsertCuratedIssueAction,
  type UpsertCuratedIssueResultData,
} from "./actions/upsert-curated-issue";

// UI Components
export {
  RepositoryEligibilityBadge,
  formatEligibilityDate,
} from "./components/repository-eligibility-badge";
export { ClaimIssueDialog } from "./components/claim-issue-dialog";
export { ClassifyRepositoryDialog } from "./components/classify-repository-dialog";
export { CuratedIssueFormDialog } from "./components/curated-issue-form-dialog";
export { IssueBankWorkspace } from "./components/issue-bank-workspace";
export { RepositoryGovernanceWorkspace } from "./components/repository-governance-workspace";

// Pull Request Ingestion (F12)
export {
  PULL_REQUEST_URL_MAX_LENGTH,
  GITHUB_FAILURE_MESSAGES,
  GITHUB_FAILURE_STATUS,
  GitHubIngestionError,
  ingestPullRequestInputSchema,
  isAlreadyRecordedResponse,
  type GitHubIngestionFailure,
  type GitHubPullRequestRef,
  type IngestPullRequestInput,
  type PullRequestState,
  type ResolvedPullRequest,
} from "./types/pull-requests";
export { parsePullRequestUrl } from "./integrations/github/parse-pr-url";
export {
  mapPullRequestState,
  toResolvedPullRequest,
  type GitHubPullRequestPayload,
} from "./integrations/github/map-pull-request";
export {
  buildPullRequestUpsert,
  buildRepositoryUpsert,
} from "./integrations/github/build-upsert-payload";

// Access gates (single source of truth for pages and navigation)
export {
  canAccessIssueBank,
  canAccessMyContributions,
  canClaimIssues,
  isActivelyEnrolled,
  isIssueCurator,
} from "./types/access";
