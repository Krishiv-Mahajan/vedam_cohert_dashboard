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
