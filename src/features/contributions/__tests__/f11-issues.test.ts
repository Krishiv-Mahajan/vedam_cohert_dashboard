import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getRepositoryClassificationHistory } from "../queries/get-repository-classifications";
import {
  REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE,
  REPOSITORY_HISTORY_MAX_PAGE_SIZE,
  chunkArray,
  claimIssueInputSchema,
  classifyRepositoryInputSchema,
  deriveIssueClaimState,
  deriveW05Permissions,
  doesIssueUrlMatchRepository,
  evaluateIssueClaimPolicy,
  flattenZodErrors,
  formatEligibilityDate,
  getClassificationLifecycleStatus,
  getPeriodState,
  getRepositoryEligibilityMeta,
  isIssueAvailableToClaim,
  isValidGitHubIssueUrl,
  mapContributionDbError,
  parseEffectivePeriod,
  parseTimestampMicros,
  releaseIssueClaimInputSchema,
  repositoryClassificationHistoryInputSchema,
  resolveClassificationTimeline,
  resolveEffectivePeriodCursorAnchor,
  safeGitHubUrl,
  selectCurrentIssueClaims,
  takeBounded,
  upsertCuratedIssueInputSchema,
} from "../types/issues";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`✗ FAIL: ${message}`);
  }
}

console.log("=== F11 SUITABLE ISSUES & REPOSITORY ELIGIBILITY UNIT TESTS ===");

const VALID_UUID_1 = "10000000-0000-4000-8000-000000000001";
const VALID_UUID_2 = "10000000-0000-4000-8000-000000000002";

// ---------------------------------------------------------------------------
// 1. claimIssueInputSchema — strict validation & membershipId rejection
// ---------------------------------------------------------------------------

const validClaim = claimIssueInputSchema.safeParse({
  issueId: VALID_UUID_1,
  note: "Reproducing locally before opening PR",
});
assert(
  validClaim.success,
  "claimIssueInputSchema accepts valid issueId + note",
);

const claimWithoutNote = claimIssueInputSchema.safeParse({
  issueId: VALID_UUID_1,
});
assert(
  claimWithoutNote.success && claimWithoutNote.data.note === null,
  "claimIssueInputSchema normalizes missing note to null",
);

const invalidClaimUuid = claimIssueInputSchema.safeParse({
  issueId: "not-a-uuid",
});
assert(
  !invalidClaimUuid.success,
  "claimIssueInputSchema rejects non-UUID issueId",
);

const forgedMembershipClaim = claimIssueInputSchema.safeParse({
  issueId: VALID_UUID_1,
  membershipId: VALID_UUID_2,
});
assert(
  !forgedMembershipClaim.success,
  "claimIssueInputSchema strictly rejects client-supplied membershipId",
);

const oversizedNoteClaim = claimIssueInputSchema.safeParse({
  issueId: VALID_UUID_1,
  note: "x".repeat(1001),
});
assert(
  !oversizedNoteClaim.success,
  "claimIssueInputSchema rejects notes exceeding 1,000 characters",
);

// ---------------------------------------------------------------------------
// 2. releaseIssueClaimInputSchema — transition & immutability guard
// ---------------------------------------------------------------------------

assert(
  releaseIssueClaimInputSchema.safeParse({
    claimId: VALID_UUID_1,
    status: "released",
  }).success,
  "releaseIssueClaimInputSchema accepts valid release transition",
);

assert(
  releaseIssueClaimInputSchema.safeParse({
    claimId: VALID_UUID_1,
    status: "completed",
    note: "PR merged upstream",
  }).success,
  "releaseIssueClaimInputSchema accepts valid completion transition",
);

assert(
  !releaseIssueClaimInputSchema.safeParse({
    claimId: VALID_UUID_1,
    status: "active",
  }).success,
  "releaseIssueClaimInputSchema rejects reactivation to 'active'",
);

assert(
  !releaseIssueClaimInputSchema.safeParse({
    claimId: VALID_UUID_1,
    status: "released",
    endedAt: "2020-01-01T00:00:00Z",
  }).success,
  "releaseIssueClaimInputSchema strictly rejects client-supplied endedAt",
);

// ---------------------------------------------------------------------------
// 3. classifyRepositoryInputSchema
// ---------------------------------------------------------------------------

assert(
  classifyRepositoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    category: "verified",
    reason: "Passed maintainer & CI readiness checklist",
    effectiveFrom: "2026-11-25T00:00:00Z",
  }).success,
  "classifyRepositoryInputSchema accepts valid classification input",
);

assert(
  !classifyRepositoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    category: "official",
    reason: "Invalid enum",
  }).success,
  "classifyRepositoryInputSchema rejects invalid category enum",
);

assert(
  !classifyRepositoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    category: "listed",
    reason: "ok",
  }).success,
  "classifyRepositoryInputSchema rejects reason shorter than 3 characters",
);

// ---------------------------------------------------------------------------
// 4. GitHub Issue URL, Read-Side URL Safety & Repo/Issue Matching
// ---------------------------------------------------------------------------

assert(
  isValidGitHubIssueUrl("https://github.com/vedam-org/cohort-app/issues/42"),
  "isValidGitHubIssueUrl accepts valid HTTPS GitHub issue URL",
);
assert(
  !isValidGitHubIssueUrl("http://github.com/vedam-org/cohort-app/issues/42"),
  "isValidGitHubIssueUrl rejects non-HTTPS http:// URL",
);
assert(
  !isValidGitHubIssueUrl("javascript:alert(1)"),
  "isValidGitHubIssueUrl rejects javascript: XSS URI",
);
assert(
  !isValidGitHubIssueUrl("https://github.com/vedam-org/cohort-app/pull/42"),
  "isValidGitHubIssueUrl rejects PR URL when issue URL is required",
);
assert(
  !isValidGitHubIssueUrl("https://evil.example/vedam/app/issues/42"),
  "isValidGitHubIssueUrl rejects non-GitHub hostnames",
);

assert(
  safeGitHubUrl("https://github.com/vedam-org/cohort-app") ===
    "https://github.com/vedam-org/cohort-app",
  "safeGitHubUrl accepts valid HTTPS GitHub repository URL",
);
assert(
  safeGitHubUrl("javascript:alert(document.cookie)") === null &&
    safeGitHubUrl("http://github.com/vedam/app") === null &&
    safeGitHubUrl("https://user:pass@github.com/vedam/app") === null &&
    safeGitHubUrl("https://evil.example/vedam/app") === null &&
    safeGitHubUrl("not a url") === null &&
    safeGitHubUrl(null) === null,
  "safeGitHubUrl rejects dangerous, HTTP, credentialed, off-host, malformed, and null URLs",
);

assert(
  doesIssueUrlMatchRepository(
    "https://www.github.com/Vedam-Org/Cohort-App/issues/42/",
    "vedam-org/cohort-app",
    42,
  ),
  "doesIssueUrlMatchRepository accepts case-insensitive owner/repo, www host, and trailing slash",
);
assert(
  !doesIssueUrlMatchRepository(
    "https://github.com/other-org/cohort-app/issues/42",
    "vedam-org/cohort-app",
    42,
  ),
  "doesIssueUrlMatchRepository rejects URL pointing to a different repository",
);
assert(
  !doesIssueUrlMatchRepository(
    "https://github.com/vedam-org/cohort-app/issues/99",
    "vedam-org/cohort-app",
    42,
  ),
  "doesIssueUrlMatchRepository rejects URL with mismatched issue number",
);
assert(
  !doesIssueUrlMatchRepository(
    "https://github.com/vedam-org/cohort-app/pull/42",
    "vedam-org/cohort-app",
    42,
  ),
  "doesIssueUrlMatchRepository rejects PR URL",
);

const validCuratedIssue = upsertCuratedIssueInputSchema.safeParse({
  repositoryId: VALID_UUID_1,
  githubIssueNumber: 42,
  title: "Add pagination cursor validation",
  htmlUrl: "https://github.com/vedam-org/cohort-app/issues/42",
  trackId: VALID_UUID_2,
  difficulty: "standard",
  scopeNotes: "Limit page size to 50.",
  status: "open",
});
assert(
  validCuratedIssue.success,
  "upsertCuratedIssueInputSchema accepts valid curated issue payload",
);

assert(
  upsertCuratedIssueInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    githubIssueNumber: 42,
    title: "A",
    htmlUrl: "https://github.com/vedam-org/cohort-app/issues/42",
    status: "open",
  }).success &&
    !upsertCuratedIssueInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      githubIssueNumber: 42,
      title: "   ",
      htmlUrl: "https://github.com/vedam-org/cohort-app/issues/42",
      status: "open",
    }).success,
  "upsertCuratedIssueInputSchema accepts 1-character titles matching DB check (1..300) and rejects empty/whitespace titles",
);

assert(
  !upsertCuratedIssueInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    githubIssueNumber: 0,
    title: "Invalid issue number",
    htmlUrl: "https://github.com/vedam-org/cohort-app/issues/1",
    status: "open",
  }).success,
  "upsertCuratedIssueInputSchema rejects zero/non-positive issue number",
);

assert(
  !upsertCuratedIssueInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    githubIssueNumber: 1,
    title: "Invalid difficulty enum",
    htmlUrl: "https://github.com/vedam-org/cohort-app/issues/1",
    difficulty: "expert",
    status: "open",
  }).success,
  "upsertCuratedIssueInputSchema rejects invalid mission_difficulty enum",
);

// ---------------------------------------------------------------------------
// 5. parseEffectivePeriod, UTC formatting & Classification Timeline
// ---------------------------------------------------------------------------

const openPeriod = parseEffectivePeriod('["2026-11-22 10:00:00+00",)');
assert(
  openPeriod.start === "2026-11-22T10:00:00.000Z" &&
    openPeriod.end === null &&
    openPeriod.isOpenEnded === true,
  "parseEffectivePeriod parses open-ended PostgreSQL tstzrange",
);

const closedPeriod = parseEffectivePeriod(
  '["2026-11-20 00:00:00+00","2026-11-22 12:30:00+00")',
);
assert(
  closedPeriod.start === "2026-11-20T00:00:00.000Z" &&
    closedPeriod.end === "2026-11-22T12:30:00.000Z" &&
    closedPeriod.isOpenEnded === false,
  "parseEffectivePeriod parses closed PostgreSQL tstzrange",
);

const emptyPeriod = parseEffectivePeriod("empty");
assert(
  emptyPeriod.start === null &&
    emptyPeriod.end === null &&
    emptyPeriod.isOpenEnded === false,
  "parseEffectivePeriod safely handles empty/malformed values",
);

const formattedUtc = formatEligibilityDate("2026-11-22T15:30:00Z");
assert(
  formattedUtc === "22 Nov 2026, 15:30 UTC",
  `formatEligibilityDate displays unambiguous UTC date + time (${formattedUtc})`,
);

const nowTimelineMs = Date.parse("2026-11-22T12:00:00Z");
assert(
  getPeriodState("2026-11-22T10:00:00Z", null, nowTimelineMs) === "current" &&
    getPeriodState("2026-11-22T12:00:00Z", null, nowTimelineMs) === "current" &&
    getPeriodState(
      "2026-11-22T10:00:00Z",
      "2026-11-22T12:00:00Z",
      nowTimelineMs,
    ) === "historical" &&
    getPeriodState("2026-11-25T00:00:00Z", null, nowTimelineMs) === "scheduled",
  "getPeriodState evaluates half-open [start, end) boundaries accurately",
);

const timelineWithOnlyFuture = resolveClassificationTimeline(
  [
    {
      id: "future-1",
      category: "verified" as const,
      effectiveStart: "2026-11-25T00:00:00Z",
      effectiveEnd: null,
    },
    {
      id: "past-1",
      category: "listed" as const,
      effectiveStart: "2026-11-10T00:00:00Z",
      effectiveEnd: "2026-11-20T00:00:00Z",
    },
  ],
  nowTimelineMs,
);
assert(
  timelineWithOnlyFuture.current === null &&
    timelineWithOnlyFuture.scheduled?.id === "future-1",
  "resolveClassificationTimeline never promotes a future open-ended classification to current",
);

const timelineMultipleFuture = resolveClassificationTimeline(
  [
    {
      id: "revoked-past",
      category: "verified" as const,
      effectiveStart: "2026-11-01T00:00:00Z",
      effectiveEnd: "2026-11-15T00:00:00Z",
    },
    {
      id: "active-listed",
      category: "listed" as const,
      effectiveStart: "2026-11-15T00:00:00Z",
      effectiveEnd: "2026-11-28T00:00:00Z",
    },
    {
      id: "sched-later",
      category: "verified" as const,
      effectiveStart: "2026-12-05T00:00:00Z",
      effectiveEnd: null,
    },
    {
      id: "sched-sooner",
      category: "practice" as const,
      effectiveStart: "2026-11-28T00:00:00Z",
      effectiveEnd: "2026-12-05T00:00:00Z",
    },
  ],
  nowTimelineMs,
);
assert(
  timelineMultipleFuture.current?.id === "active-listed" &&
    timelineMultipleFuture.scheduled?.id === "sched-sooner",
  "resolveClassificationTimeline selects current active and earliest scheduled period",
);

// ---------------------------------------------------------------------------
// 6. Eligibility Display Rules (R11.1 & R11.2)
// ---------------------------------------------------------------------------

const practiceMeta = getRepositoryEligibilityMeta("practice");
assert(
  practiceMeta.isRewardEligible === false &&
    practiceMeta.rewardNotice.toLowerCase().includes("never earn vc"),
  "R11.2: practice category explicitly states issues never earn VC",
);

const listedMeta = getRepositoryEligibilityMeta("listed");
assert(
  listedMeta.isRewardEligible === false &&
    listedMeta.shortBadge.toLowerCase().includes("not yet vc"),
  "listed category clearly states not yet VC eligible",
);

const verifiedMeta = getRepositoryEligibilityMeta("verified");
assert(
  verifiedMeta.isRewardEligible === true &&
    verifiedMeta.rewardNotice.toLowerCase().includes("does not guarantee"),
  "verified category states effective merge-date eligibility without promising awards",
);

// ---------------------------------------------------------------------------
// 7. Policy Evaluation Parity (`evaluateIssueClaimPolicy`)
// ---------------------------------------------------------------------------

const policyNow = Date.parse("2026-11-22T12:00:00Z");

assert(
  evaluateIssueClaimPolicy({ error: true, policy: null }, policyNow).status ===
    "query_error",
  "evaluateIssueClaimPolicy surfaces query_error instead of missing_policy",
);

assert(
  evaluateIssueClaimPolicy({ error: false, policy: null }, policyNow).status ===
    "missing_policy",
  "evaluateIssueClaimPolicy reports missing_policy when no issue_claims policy row exists",
);

// Offset equal-boundary: 2026-11-22T17:30:00+05:30 === 2026-11-22T12:00:00Z
const offsetBoundaryActive = evaluateIssueClaimPolicy(
  {
    error: false,
    policy: {
      policy_versions: [
        {
          status: "approved",
          config: { claim_days: 7 },
          unresolved_keys: [],
          effective_from: "2026-11-22T17:30:00+05:30",
          effective_to: null,
        },
      ],
    },
  },
  policyNow,
);
assert(
  offsetBoundaryActive.status === "active" &&
    offsetBoundaryActive.claimDays === 7,
  "evaluateIssueClaimPolicy handles non-UTC offsets at exact effective_from == nowMs",
);

assert(
  evaluateIssueClaimPolicy(
    {
      error: false,
      policy: {
        policy_versions: [
          {
            status: "approved",
            config: { claim_days: 7 },
            unresolved_keys: [],
            effective_from: "2026-11-20T00:00:00Z",
            effective_to: "2026-11-22T17:30:00+05:30",
          },
        ],
      },
    },
    policyNow,
  ).status === "no_effective_version",
  "evaluateIssueClaimPolicy treats exact effective_to == nowMs as inactive",
);

assert(
  evaluateIssueClaimPolicy(
    {
      error: false,
      policy: {
        policy_versions: [
          {
            status: "approved",
            config: { claim_days: 7 },
            unresolved_keys: [],
            effective_from: "not-a-timestamp",
            effective_to: null,
          },
          {
            status: "approved",
            config: { claim_days: 7 },
            unresolved_keys: [],
            effective_from: "2026-11-20T00:00:00Z",
            effective_to: "invalid-end",
          },
        ],
      },
    },
    policyNow,
  ).status === "no_effective_version",
  "evaluateIssueClaimPolicy safely ignores invalid effective_from/effective_to timestamps",
);

const supersededActive = evaluateIssueClaimPolicy(
  {
    error: false,
    policy: {
      policy_versions: [
        {
          status: "superseded",
          config: { claim_days: 5 },
          unresolved_keys: [],
          effective_from: "2026-11-20T00:00:00Z",
          effective_to: "2026-11-25T00:00:00Z",
        },
        {
          status: "approved",
          config: { claim_days: 10 },
          unresolved_keys: [],
          effective_from: "2026-11-25T00:00:00Z",
          effective_to: null,
        },
      ],
    },
  },
  policyNow,
);
assert(
  supersededActive.status === "active" && supersededActive.claimDays === 5,
  "evaluateIssueClaimPolicy recognizes superseded version still inside its effective window",
);

assert(
  evaluateIssueClaimPolicy(
    {
      error: false,
      policy: {
        policy_versions: [
          {
            status: "superseded",
            config: { claim_days: 5 },
            unresolved_keys: [],
            effective_from: "2026-11-01T00:00:00Z",
            effective_to: "2026-11-10T00:00:00Z",
          },
        ],
      },
    },
    policyNow,
  ).status === "no_effective_version",
  "evaluateIssueClaimPolicy does NOT treat expired superseded versions as active",
);

assert(
  evaluateIssueClaimPolicy(
    {
      error: false,
      policy: {
        policy_versions: [
          {
            status: "approved",
            config: { claim_days: 7 },
            unresolved_keys: ["claim_days"],
            effective_from: "2026-11-20T00:00:00Z",
            effective_to: null,
          },
        ],
      },
    },
    policyNow,
  ).status === "unresolved",
  "evaluateIssueClaimPolicy blocks unresolved_keys containing claim_days",
);

assert(
  evaluateIssueClaimPolicy(
    {
      error: false,
      policy: {
        policy_versions: [
          {
            status: "approved",
            config: { claim_days: "7" },
            unresolved_keys: [],
            effective_from: "2026-11-20T00:00:00Z",
            effective_to: null,
          },
        ],
      },
    },
    policyNow,
  ).status === "invalid_value" &&
    evaluateIssueClaimPolicy(
      {
        error: false,
        policy: {
          policy_versions: [
            {
              status: "approved",
              config: { claim_days: 0 },
              unresolved_keys: [],
              effective_from: "2026-11-20T00:00:00Z",
              effective_to: null,
            },
          ],
        },
      },
      policyNow,
    ).status === "invalid_value" &&
    evaluateIssueClaimPolicy(
      {
        error: false,
        policy: {
          policy_versions: [
            {
              status: "approved",
              config: { claim_days: 7.5 },
              unresolved_keys: [],
              effective_from: "2026-11-20T00:00:00Z",
              effective_to: null,
            },
          ],
        },
      },
      policyNow,
    ).status === "invalid_value",
  "evaluateIssueClaimPolicy rejects string, non-positive, and non-integer claim_days identically to Postgres",
);

// ---------------------------------------------------------------------------
// 8. Stale Claim Detection (R11.3) & Bounded Helper
// ---------------------------------------------------------------------------

const nowMs = Date.parse("2026-11-22T12:00:00Z");

assert(
  deriveIssueClaimState(null, nowMs).state === "unclaimed",
  "null active claim evaluates to unclaimed",
);

assert(
  deriveIssueClaimState(
    { status: "active", expiresAt: "2026-11-25T12:00:00Z", isOwnClaim: true },
    nowMs,
  ).state === "active_mine",
  "unexpired own claim evaluates to active_mine",
);

assert(
  deriveIssueClaimState(
    { status: "active", expiresAt: "2026-11-25T12:00:00Z", isOwnClaim: false },
    nowMs,
  ).state === "active_other",
  "unexpired peer claim evaluates to active_other",
);

const staleResult = deriveIssueClaimState(
  { status: "active", expiresAt: "2026-11-21T12:00:00Z", isOwnClaim: false },
  nowMs,
);
assert(
  staleResult.state === "stale_reclaimable" &&
    staleResult.isExpiredActive === true,
  "R11.3: expired active claim evaluates to stale_reclaimable",
);

const boundBelow = takeBounded([1, 2], 3);
const boundExact = takeBounded([1, 2, 3], 3);
const boundOver = takeBounded([1, 2, 3, 4], 3);
assert(
  boundBelow.items.length === 2 &&
    !boundBelow.hasMore &&
    boundExact.items.length === 3 &&
    !boundExact.hasMore &&
    boundOver.items.length === 3 &&
    boundOver.hasMore,
  "takeBounded accurately slices limit+1 fetches and flags truncation",
);

// ---------------------------------------------------------------------------
// 9. Postgres Error Mapping (including policy_blocked & immutability triggers)
// ---------------------------------------------------------------------------

assert(
  mapContributionDbError({
    code: "P0001",
    message:
      "Blocked: no approved issue_claims policy is effective at 2026-11-22",
  }).code === "policy_blocked",
  "missing issue_claims policy maps to policy_blocked",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message:
      "Blocked: policy value claim_days is unresolved in policy version 10000000-0000-0000-0000-000000000001",
  }).code === "policy_blocked",
  "private.policy_value unresolved claim_days maps to policy_blocked",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message:
      "Blocked: policy value claim_days is not defined in policy version 10000000-0000-0000-0000-000000000001",
  }).code === "policy_blocked",
  "private.policy_value undefined claim_days maps to policy_blocked",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message: "issue_claims.claim_days must be a positive integer",
  }).code === "policy_blocked",
  "invalid issue_claims.claim_days duration maps to policy_blocked",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message:
      "Blocked: policy decision D08 (Authentication and GitHub access) is unresolved",
  }).code === "internal_error",
  "unrelated policy decisions (e.g. D08) do not misclassify as issue_claims policy_blocked",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message: "Curated issue repository and issue number are immutable",
  }).code === "validation_error",
  "curated issue identity immutability trigger maps to validation_error",
);

const GENERIC_DB_FALLBACK_MESSAGE =
  "The operation could not be completed. Please try again.";

// Test 1 (Issue #18): Genuine application-generated invalid pagination cursor
const genuineCursorErr = mapContributionDbError({
  code: "22P02",
  message: "Invalid effective period pagination cursor.",
});
assert(
  genuineCursorErr.code === "validation_error" &&
    genuineCursorErr.message === "Invalid pagination cursor.",
  "Test 1 (Issue #18): genuine app-generated invalid pagination cursor maps to validation_error with exact safe message",
);

// Test 2 (Issue #18): Unrelated invalid UUID 22P02 maps to generic internal_error
const invalidUuid22P02 = mapContributionDbError({
  code: "22P02",
  message: 'invalid input syntax for type uuid: "bad-id"',
});
assert(
  invalidUuid22P02.code === "internal_error" &&
    invalidUuid22P02.message === GENERIC_DB_FALLBACK_MESSAGE &&
    !invalidUuid22P02.message.toLowerCase().includes("cursor") &&
    !invalidUuid22P02.message.includes("bad-id") &&
    !invalidUuid22P02.message.toLowerCase().includes("uuid"),
  "Test 2 (Issue #18): invalid UUID 22P02 maps to generic internal_error without leaking details or blaming cursor",
);

// Test 3 (Issue #18): Unrelated invalid enum 22P02 maps to generic internal_error
const invalidEnum22P02 = mapContributionDbError({
  code: "22P02",
  message: 'invalid input value for enum repository_category: "gold"',
});
assert(
  invalidEnum22P02.code === "internal_error" &&
    invalidEnum22P02.message === GENERIC_DB_FALLBACK_MESSAGE &&
    !invalidEnum22P02.message.toLowerCase().includes("cursor") &&
    !invalidEnum22P02.message.includes("gold") &&
    !invalidEnum22P02.message.includes("repository_category"),
  "Test 3 (Issue #18): invalid enum 22P02 maps to generic internal_error without leaking enum details",
);

// Test 4 (Issue #18): Unrelated invalid timestamp (22P02 and PostgreSQL 17 22007) maps to generic internal_error
const invalidTimestamp22P02 = mapContributionDbError({
  code: "22P02",
  message:
    'invalid input syntax for type timestamp with time zone: "not-a-date"',
});
const invalidTimestamp22007 = mapContributionDbError({
  code: "22007",
  message:
    'invalid input syntax for type timestamp with time zone: "not-a-date"',
});
assert(
  invalidTimestamp22P02.code === "internal_error" &&
    invalidTimestamp22P02.message === GENERIC_DB_FALLBACK_MESSAGE &&
    !invalidTimestamp22P02.message.toLowerCase().includes("cursor") &&
    !invalidTimestamp22P02.message.includes("not-a-date") &&
    invalidTimestamp22007.code === "internal_error" &&
    invalidTimestamp22007.message === GENERIC_DB_FALLBACK_MESSAGE &&
    !invalidTimestamp22007.message.includes("not-a-date"),
  "Test 4 (Issue #18): invalid timestamp (22P02 and 22007) maps to generic internal_error without leaking timestamp details",
);

// Test 5 (Issue #18): Unrelated invalid integer 22P02 maps to generic internal_error
const invalidInt22P02 = mapContributionDbError({
  code: "22P02",
  message: 'invalid input syntax for type integer: "NaN"',
});
assert(
  invalidInt22P02.code === "internal_error" &&
    invalidInt22P02.message === GENERIC_DB_FALLBACK_MESSAGE &&
    !invalidInt22P02.message.toLowerCase().includes("cursor") &&
    !invalidInt22P02.message.includes("NaN"),
  "Test 5 (Issue #18): invalid integer 22P02 maps to generic internal_error without leaking integer details",
);

// Test 6 (Issue #18): Raw PostgreSQL malformed/inverted range errors without app sentinel
const rawMalformedRange22P02 = mapContributionDbError({
  code: "22P02",
  message: 'malformed range literal: "not-a-range"',
});
const rawInvertedRange22000 = mapContributionDbError({
  code: "22000",
  message: "range lower bound must be less than or equal to range upper bound",
});
assert(
  rawMalformedRange22P02.code === "internal_error" &&
    rawMalformedRange22P02.message === GENERIC_DB_FALLBACK_MESSAGE &&
    rawInvertedRange22000.code === "internal_error" &&
    rawInvertedRange22000.message === GENERIC_DB_FALLBACK_MESSAGE,
  "Test 6 (Issue #18): raw PostgreSQL malformed (22P02) and inverted (22000) range errors fall back safely to internal_error",
);

// Test 7 (Issue #18): Existing PostgreSQL error mappings across all F11 actions preserved
const ownMembership42501 = mapContributionDbError({
  code: "42501",
  message: "Claims are made from your own membership",
});
const genericRls42501 = mapContributionDbError({
  code: "42501",
  message:
    'new row violates row-level security policy for table "curated_issues"',
});
const curatedDup23505 = mapContributionDbError({
  code: "23505",
  message:
    'duplicate key value violates unique constraint "curated_issues_key"',
});
const genericDup23505 = mapContributionDbError({
  code: "23505",
  message: 'duplicate key value violates unique constraint "other_idx"',
});
const fkNotFound23503 = mapContributionDbError({
  code: "23503",
  message:
    'insert or update on table "curated_issues" violates foreign key constraint "curated_issues_repository_id_fkey"',
});
const repoChangedP0001 = mapContributionDbError({
  code: "P0001",
  message: `Issue ${VALID_UUID_1} changed repository during claim`,
});
const notOpenP0001 = mapContributionDbError({
  code: "P0001",
  message: `Issue ${VALID_UUID_1} is not open`,
});
const inactiveMemberP0001 = mapContributionDbError({
  code: "P0001",
  message: "Only active members can claim issues",
});
const endRetroactiveP0001 = mapContributionDbError({
  code: "P0001",
  message: "Repository eligibility cannot end retroactively",
});
const alreadyClassifiedP0001 = mapContributionDbError({
  code: "P0001",
  message: "Repository is already verified",
});
assert(
  ownMembership42501.code === "forbidden" &&
    ownMembership42501.message ===
      "Claims can only be created from your own active membership." &&
    genericRls42501.code === "forbidden" &&
    genericRls42501.message ===
      "You do not hold the required scoped role grant or membership permission for this action." &&
    curatedDup23505.code === "conflict" &&
    curatedDup23505.message ===
      "That GitHub issue number is already curated for this repository." &&
    genericDup23505.code === "conflict" &&
    genericDup23505.message ===
      "This record conflicts with an existing entry." &&
    fkNotFound23503.code === "not_found" &&
    fkNotFound23503.message ===
      "The referenced repository, track, or issue could not be found." &&
    repoChangedP0001.code === "conflict" &&
    repoChangedP0001.message ===
      "This issue changed repository while claiming. Refresh the issue bank and try again." &&
    notOpenP0001.code === "conflict" &&
    notOpenP0001.message === "Only open issues can be claimed." &&
    inactiveMemberP0001.code === "forbidden" &&
    inactiveMemberP0001.message ===
      "Only active cohort members can claim issues." &&
    endRetroactiveP0001.code === "validation_error" &&
    endRetroactiveP0001.message ===
      "Repository eligibility dates cannot be retroactive. Choose the current time or a future effective timestamp." &&
    alreadyClassifiedP0001.code === "conflict" &&
    alreadyClassifiedP0001.message ===
      "The repository is already classified under that category.",
  "Test 7 (Issue #18): existing 42501, 23505, 23503, and P0001 mappings preserve exact codes and messages across all F11 actions",
);

// Test 9 (Issue #18): Normalization, missing/unexpected fields, and sentinel-spoofing edge cases
const nullMessage22P02 = mapContributionDbError({
  code: "22P02",
  message: null,
});
const missingMessage22P02 = mapContributionDbError({
  code: "22P02",
});
const emptyErrorObj = mapContributionDbError({});
const unexpectedRuntimeObj = mapContributionDbError({
  code: 22 as unknown as string,
  message: { bad: true } as unknown as string,
});
const uppercaseSentinel = mapContributionDbError({
  code: "22P02",
  message: "  INVALID EFFECTIVE PERIOD PAGINATION CURSOR.  ",
});
const lowercaseCodeSentinel = mapContributionDbError({
  code: " 22p02 ",
  message: "Invalid effective period pagination cursor.",
});
const noCodeSentinel = mapContributionDbError({
  message: "Invalid effective period pagination cursor.",
});
const pgCursorNotFound = mapContributionDbError({
  code: "34000",
  message: 'cursor "portal_1" does not exist',
});
const uuidWithCursorWord = mapContributionDbError({
  code: "22P02",
  message: 'invalid input syntax for type uuid: "cursor-123"',
});
const uuidSpoofingSentinel = mapContributionDbError({
  code: "22P02",
  message:
    'invalid input syntax for type uuid: "invalid effective period pagination cursor"',
});
const uuidSpoofingDomainText = mapContributionDbError({
  code: "22P02",
  message: 'invalid input syntax for type uuid: "is not open"',
});
const uuidSpoofingImmutabilityText = mapContributionDbError({
  code: "22P02",
  message:
    'invalid input syntax for type uuid: "curated issue repository and issue number are immutable"',
});
const uuidSpoofingRlsText = mapContributionDbError({
  code: "22P02",
  message: 'invalid input syntax for type uuid: "row-level security"',
});
const rlsWithSentinelText = mapContributionDbError({
  code: "42501",
  message: "Invalid effective period pagination cursor.",
});
assert(
  nullMessage22P02.code === "internal_error" &&
    nullMessage22P02.message === GENERIC_DB_FALLBACK_MESSAGE &&
    missingMessage22P02.code === "internal_error" &&
    missingMessage22P02.message === GENERIC_DB_FALLBACK_MESSAGE &&
    emptyErrorObj.code === "internal_error" &&
    emptyErrorObj.message === GENERIC_DB_FALLBACK_MESSAGE &&
    unexpectedRuntimeObj.code === "internal_error" &&
    unexpectedRuntimeObj.message === GENERIC_DB_FALLBACK_MESSAGE &&
    uppercaseSentinel.code === "validation_error" &&
    uppercaseSentinel.message === "Invalid pagination cursor." &&
    lowercaseCodeSentinel.code === "validation_error" &&
    lowercaseCodeSentinel.message === "Invalid pagination cursor." &&
    noCodeSentinel.code === "validation_error" &&
    noCodeSentinel.message === "Invalid pagination cursor." &&
    pgCursorNotFound.code === "internal_error" &&
    pgCursorNotFound.message === GENERIC_DB_FALLBACK_MESSAGE &&
    uuidWithCursorWord.code === "internal_error" &&
    uuidWithCursorWord.message === GENERIC_DB_FALLBACK_MESSAGE &&
    uuidSpoofingSentinel.code === "internal_error" &&
    uuidSpoofingSentinel.message === GENERIC_DB_FALLBACK_MESSAGE &&
    uuidSpoofingDomainText.code === "internal_error" &&
    uuidSpoofingDomainText.message === GENERIC_DB_FALLBACK_MESSAGE &&
    uuidSpoofingImmutabilityText.code === "internal_error" &&
    uuidSpoofingImmutabilityText.message === GENERIC_DB_FALLBACK_MESSAGE &&
    uuidSpoofingRlsText.code === "internal_error" &&
    uuidSpoofingRlsText.message === GENERIC_DB_FALLBACK_MESSAGE &&
    rlsWithSentinelText.code === "forbidden" &&
    rlsWithSentinelText.message ===
      "You do not hold the required scoped role grant or membership permission for this action.",
  "Test 9 (Issue #18): error normalization handles null/missing/unexpected fields, case-insensitive sentinel and SQLSTATE, and rejects cursor-wording or domain-text spoofing in 22P02",
);

assert(
  mapContributionDbError({
    code: "23505",
    message:
      'duplicate key value violates unique constraint "issue_claims_one_active_idx"',
  }).code === "conflict",
  "concurrent active claim maps to conflict",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message: "Cannot claim an issue in an archived repository",
  }).code === "conflict",
  "archived repository error maps to conflict",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message: "Cannot claim an issue in a deleted repository",
  }).code === "conflict",
  "deleted repository error maps to conflict",
);

assert(
  mapContributionDbError({
    code: "P0001",
    message: "Repository eligibility cannot start retroactively",
  }).code === "validation_error",
  "retroactive classification error maps to validation_error",
);

assert(
  mapContributionDbError({
    code: "42501",
    message: "Issue claim identity and timing fields are immutable",
  }).code === "forbidden",
  "claim immutability guard violation maps to forbidden",
);

const fallbackErr = mapContributionDbError({
  code: "XX000",
  message: "SELECT * FROM internal_secret_table failed",
});
assert(
  fallbackErr.code === "internal_error" &&
    !fallbackErr.message.includes("SELECT"),
  "fallback error never leaks raw SQL details",
);

// ---------------------------------------------------------------------------
// 10. W05 Permission Derivation
// ---------------------------------------------------------------------------

const studentPerms = deriveW05Permissions([]);
assert(
  !studentPerms.canAccessW05,
  "user with no staff grants cannot access W05",
);

const mentorPerms = deriveW05Permissions([
  { role: "mentor", scope_type: "pod", scope_id: VALID_UUID_1 },
]);
assert(!mentorPerms.canAccessW05, "pod mentor alone cannot access W05");

const trackLeadPerms = deriveW05Permissions([
  { role: "track_lead", scope_type: "track", scope_id: VALID_UUID_1 },
]);
assert(
  trackLeadPerms.canAccessW05 &&
    !trackLeadPerms.canClassifyGlobal &&
    trackLeadPerms.curatableTrackIds.includes(VALID_UUID_1),
  "scoped track_lead accesses W05 for track curation only, not repo classification",
);

const verifierPerms = deriveW05Permissions([
  { role: "verification_lead", scope_type: "global", scope_id: null },
]);
assert(
  verifierPerms.canAccessW05 &&
    verifierPerms.canClassifyGlobal &&
    !verifierPerms.canCurateGlobal,
  "global verification_lead accesses W05 for repo classification",
);

const techLeadPerms = deriveW05Permissions([
  { role: "technical_lead", scope_type: "global", scope_id: null },
]);
assert(
  techLeadPerms.canAccessW05 &&
    techLeadPerms.canClassifyGlobal &&
    techLeadPerms.canCurateGlobal,
  "global technical_lead can both classify repositories and curate issues",
);

// ---------------------------------------------------------------------------
// 11. Classification Lifecycle Status, Batching & Paginated History Schema
// ---------------------------------------------------------------------------

assert(
  getClassificationLifecycleStatus("current", false) === "current" &&
    getClassificationLifecycleStatus("current", true) ===
      "current_revocation_scheduled" &&
    getClassificationLifecycleStatus("scheduled", false) === "scheduled" &&
    getClassificationLifecycleStatus("historical", true) === "revoked" &&
    getClassificationLifecycleStatus("historical", false) === "expired",
  "getClassificationLifecycleStatus distinguishes current, scheduled revocation, future scheduled, revoked, and expired states",
);

const chunks = chunkArray([1, 2, 3, 4, 5], 2);
assert(
  chunks.length === 3 &&
    chunks[0].length === 2 &&
    chunks[1].length === 2 &&
    chunks[2].length === 1 &&
    chunkArray([], 2).length === 0 &&
    chunkArray([1, 2], 0).length === 0,
  "chunkArray splits repository batches cleanly and handles empty/zero inputs",
);

const defaultHistoryInput =
  repositoryClassificationHistoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
  });
assert(
  defaultHistoryInput.success &&
    defaultHistoryInput.data.limit === REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE &&
    defaultHistoryInput.data.offset === 0,
  "repositoryClassificationHistoryInputSchema applies default limit and offset",
);

const explicitHistoryInput =
  repositoryClassificationHistoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    limit: REPOSITORY_HISTORY_MAX_PAGE_SIZE,
    offset: 1200,
    beforeEffectivePeriod:
      '["2026-11-22 10:00:00+00","2026-11-22 12:00:00+00")',
  });
assert(
  explicitHistoryInput.success &&
    explicitHistoryInput.data.limit === REPOSITORY_HISTORY_MAX_PAGE_SIZE &&
    explicitHistoryInput.data.offset === 1200 &&
    explicitHistoryInput.data.beforeEffectivePeriod ===
      '["2026-11-22 10:00:00+00","2026-11-22 12:00:00+00")',
  "repositoryClassificationHistoryInputSchema accepts valid explicit pagination and keyset cursor beyond row 1,000",
);

const cursorOnlyHistoryInput =
  repositoryClassificationHistoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    beforeEffectivePeriod:
      '["2026-11-22 10:00:00+00","2026-11-22 12:00:00+00")',
  });
assert(
  cursorOnlyHistoryInput.success &&
    cursorOnlyHistoryInput.data.limit ===
      REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE &&
    cursorOnlyHistoryInput.data.offset === 0 &&
    cursorOnlyHistoryInput.data.beforeEffectivePeriod ===
      '["2026-11-22 10:00:00+00","2026-11-22 12:00:00+00")',
  "repositoryClassificationHistoryInputSchema accepts cursor-only input without offset",
);

const openEndedCursorInput =
  repositoryClassificationHistoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    beforeEffectivePeriod: '["2026-11-22 10:00:00.123456+00",)',
  });
assert(
  openEndedCursorInput.success,
  "repositoryClassificationHistoryInputSchema accepts open-ended microsecond tstzrange cursors",
);

assert(
  !repositoryClassificationHistoryInputSchema.safeParse({
    repositoryId: VALID_UUID_1,
    limit: REPOSITORY_HISTORY_MAX_PAGE_SIZE + 1,
  }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      limit: 0,
    }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      offset: -1,
    }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      beforeEffectivePeriod: "not-a-tstzrange",
    }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      beforeEffectivePeriod: '["not-a-timestamp",)',
    }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      beforeEffectivePeriod:
        '["2026-11-22 12:00:00+00","2026-11-22 11:00:00+00")',
    }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      beforeEffectivePeriod:
        '["2026-11-22 10:00:00.123456+00","2026-11-22 10:00:00.123001+00")',
    }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      beforeEffectivePeriod:
        '["2026-11-22 10:00:00.123456+00","2026-11-22 15:30:00.123456+05:30")',
    }).success &&
    !repositoryClassificationHistoryInputSchema.safeParse({
      repositoryId: VALID_UUID_1,
      unknownField: true,
    }).success,
  "repositoryClassificationHistoryInputSchema rejects out-of-range limits, negative offsets, malformed/unparseable/inverted/empty cursors, and unknown fields",
);

// ---------------------------------------------------------------------------
// 12. Issue #17: getRepositoryClassificationHistory Query & Failure Unit Tests
// ---------------------------------------------------------------------------

interface MockClassificationRow {
  id: string;
  repository_id: string;
  category: "practice" | "listed" | "verified";
  effective_period: string;
  reason: string;
  end_reason: string | null;
  is_revocation: boolean;
  policy_version_id: string | null;
  created_at: string;
}

interface RecordedHistoryQuery {
  table: string;
  columns: string;
  countMode: string | undefined;
  head: boolean | undefined;
  eqFilters: Array<{ column: string; value: string }>;
  ltFilter: { column: string; value: string } | null;
  gteFilter: { column: string; value: string } | null;
  range: { from: number; to: number } | null;
}

interface MockHistoryQueryResponse {
  data: MockClassificationRow[] | null;
  error: {
    code?: string | null;
    message?: string | null;
    details?: string | null;
    hint?: string | null;
  } | null;
  count: number | null;
}

function makeMockClassificationRow(
  idx: number,
  repositoryId: string = VALID_UUID_1,
): MockClassificationRow {
  const sec = String(idx % 60).padStart(2, "0");
  const nextSec = String((idx % 60) + 1).padStart(2, "0");
  return {
    id: `30000000-0000-4000-8000-${String(idx).padStart(12, "0")}`,
    repository_id: repositoryId,
    category: idx % 2 === 0 ? "listed" : "practice",
    effective_period: `["2026-11-22 10:00:${sec}+00","2026-11-22 10:00:${nextSec}+00")`,
    reason: `Classification #${idx}`,
    end_reason: "Superseded",
    is_revocation: false,
    policy_version_id: null,
    created_at: `2026-11-22T10:00:${sec}.000Z`,
  };
}

function createMockHistorySupabase(handlers: {
  pageQuery: MockHistoryQueryResponse;
  precedingCountQuery?: MockHistoryQueryResponse;
}): {
  client: SupabaseClient<Database>;
  recorded: RecordedHistoryQuery[];
} {
  const recorded: RecordedHistoryQuery[] = [];

  const from = (table: string) => {
    const state: RecordedHistoryQuery = {
      table,
      columns: "",
      countMode: undefined,
      head: undefined,
      eqFilters: [],
      ltFilter: null,
      gteFilter: null,
      range: null,
    };

    const resolveResponse = (): MockHistoryQueryResponse => {
      recorded.push(state);
      if (state.gteFilter !== null || state.head === true) {
        return (
          handlers.precedingCountQuery ?? {
            data: null,
            error: {
              code: "XX000",
              message: "Unexpected preceding count query",
            },
            count: null,
          }
        );
      }
      return handlers.pageQuery;
    };

    const builder = {
      select(
        columns: string,
        opts?: { count?: "exact" | "planned" | "estimated"; head?: boolean },
      ) {
        state.columns = columns;
        state.countMode = opts?.count;
        state.head = opts?.head;
        return builder;
      },
      eq(column: string, value: string) {
        state.eqFilters.push({ column, value });
        return builder;
      },
      lt(column: string, value: string) {
        state.ltFilter = { column, value };
        return builder;
      },
      gte(column: string, value: string) {
        state.gteFilter = { column, value };
        return builder;
      },
      order() {
        return builder;
      },
      range(fromIdx: number, toIdx: number) {
        state.range = { from: fromIdx, to: toIdx };
        return builder;
      },
      then<TResult1 = MockHistoryQueryResponse, TResult2 = never>(
        onfulfilled?:
          | ((
              value: MockHistoryQueryResponse,
            ) => TResult1 | PromiseLike<TResult1>)
          | null,
        onrejected?:
          ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return Promise.resolve(resolveResponse()).then(
          onfulfilled ?? undefined,
          onrejected ?? undefined,
        );
      },
    };

    return builder;
  };

  return {
    client: { from } as unknown as SupabaseClient<Database>,
    recorded,
  };
}

async function runHistoryQueryUnitTests() {
  // Test 9a: Page query error fails closed even when preceding count query succeeds
  {
    const { client } = createMockHistorySupabase({
      pageQuery: {
        data: null,
        error: { code: "57014", message: "statement timeout" },
        count: null,
      },
      precedingCountQuery: {
        data: null,
        error: null,
        count: 20,
      },
    });

    const res = await getRepositoryClassificationHistory(client, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      beforeEffectivePeriod: '["2026-11-22 11:00:00+00",)',
    });

    assert(
      res.data === null && res.error?.code === "57014",
      "Test 9a (Issue #17): page query failure returns error and null data even when preceding count succeeds",
    );
  }

  // Test 9b: Preceding count query error fails closed and never substitutes zero
  {
    const rows = Array.from({ length: 21 }, (_, idx) =>
      makeMockClassificationRow(idx + 1),
    );
    const { client } = createMockHistorySupabase({
      pageQuery: {
        data: rows,
        error: null,
        count: 100,
      },
      precedingCountQuery: {
        data: null,
        error: { code: "42501", message: "permission denied" },
        count: null,
      },
    });

    const res = await getRepositoryClassificationHistory(client, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      beforeEffectivePeriod: '["2026-11-22 11:00:00+00",)',
    });

    assert(
      res.data === null && res.error?.code === "42501",
      "Test 9b (Issue #17): preceding count query error fails closed without returning partial/zeroed totalCount",
    );
  }

  // Test 9c: Missing count header on preceding count query fails closed
  {
    const rows = [makeMockClassificationRow(1)];
    const { client } = createMockHistorySupabase({
      pageQuery: {
        data: rows,
        error: null,
        count: 1,
      },
      precedingCountQuery: {
        data: null,
        error: null,
        count: null,
      },
    });

    const res = await getRepositoryClassificationHistory(client, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      beforeEffectivePeriod: '["2026-11-22 11:00:00+00",)',
    });

    assert(
      res.data === null && res.error !== null,
      "Test 9c (Issue #17): null count on preceding count query fails closed (never defaults to 0)",
    );
  }

  // Test 9d: Missing count header on page query fails closed in both cursor and offset modes
  {
    const rows = [makeMockClassificationRow(1)];
    const { client: cursorClient } = createMockHistorySupabase({
      pageQuery: {
        data: rows,
        error: null,
        count: null,
      },
      precedingCountQuery: {
        data: null,
        error: null,
        count: 5,
      },
    });

    const cursorRes = await getRepositoryClassificationHistory(cursorClient, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      beforeEffectivePeriod: '["2026-11-22 11:00:00+00",)',
    });

    const { client: offsetClient } = createMockHistorySupabase({
      pageQuery: {
        data: rows,
        error: null,
        count: null,
      },
    });

    const offsetRes = await getRepositoryClassificationHistory(offsetClient, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      offset: 0,
    });

    assert(
      cursorRes.data === null &&
        cursorRes.error !== null &&
        offsetRes.data === null &&
        offsetRes.error !== null,
      "Test 9d (Issue #17): null count on page query fails closed in both cursor and offset modes",
    );
  }

  // Test 9e: Microsecond open-ended cursor anchoring, repo scoping, drifted-offset immunity,
  // terminal cursor page, offset-only single query, and upfront invalid cursor rejection.
  {
    const rows = Array.from({ length: 21 }, (_, idx) =>
      makeMockClassificationRow(idx + 1),
    );
    const { client, recorded } = createMockHistorySupabase({
      pageQuery: {
        data: rows,
        error: null,
        count: 1181,
      },
      precedingCountQuery: {
        data: null,
        error: null,
        count: 21,
      },
    });

    const openCursor = '["2026-11-22 11:00:00.123456+00",)';
    const expectedAnchor =
      '["2026-11-22 11:00:00.123456+00","2026-11-22 11:00:00.123456+00"]';

    const res = await getRepositoryClassificationHistory(client, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      offset: 999,
      beforeEffectivePeriod: openCursor,
    });

    const ltQuery = recorded.find((q) => q.ltFilter !== null);
    const gteQuery = recorded.find((q) => q.gteFilter !== null);

    assert(
      res.error === null &&
        res.data !== null &&
        res.data.totalCount === 1202 &&
        res.data.offset === 21 &&
        res.data.nextOffset === 41 &&
        res.data.remainingOlderCount === 1161 &&
        res.data.hasMore === true &&
        recorded.length === 2 &&
        ltQuery?.ltFilter?.value === expectedAnchor &&
        gteQuery?.gteFilter?.value === expectedAnchor &&
        gteQuery?.head === true &&
        recorded.every((q) =>
          q.eqFilters.some(
            (f) => f.column === "repository_id" && f.value === VALID_UUID_1,
          ),
        ),
      "Test 9e (Issue #17): open-ended cursor anchors with full microsecond precision on both .lt and .gte, scopes both queries by repository_id, and ignores drifted offset=999",
    );

    // Terminal cursor page (hasMore=false) must yield nextOffset=null even when precedingCount > 0
    const { client: termClient } = createMockHistorySupabase({
      pageQuery: {
        data: rows.slice(0, 11),
        error: null,
        count: 11,
      },
      precedingCountQuery: {
        data: null,
        error: null,
        count: 1190,
      },
    });

    const termRes = await getRepositoryClassificationHistory(termClient, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      beforeEffectivePeriod:
        '["2026-11-22 10:00:00+00","2026-11-22 10:01:00+00")',
    });

    assert(
      termRes.error === null &&
        termRes.data?.items.length === 11 &&
        termRes.data.totalCount === 1201 &&
        termRes.data.offset === 1190 &&
        termRes.data.remainingOlderCount === 0 &&
        termRes.data.hasMore === false &&
        termRes.data.nextOffset === null &&
        termRes.data.nextBeforeEffectivePeriod === null,
      "Test 9f (Issue #17): terminal cursor page returns authoritative totalCount/offset and null nextOffset",
    );

    // Offset-only request executes only one query (never runs a preceding count query)
    const { client: offsetClient, recorded: offsetRecorded } =
      createMockHistorySupabase({
        pageQuery: {
          data: rows.slice(0, 5),
          error: null,
          count: 5,
        },
      });

    const offsetRes = await getRepositoryClassificationHistory(offsetClient, {
      repositoryId: VALID_UUID_1,
      limit: 20,
      offset: 0,
    });

    assert(
      offsetRes.error === null &&
        offsetRes.data?.totalCount === 5 &&
        offsetRes.data.offset === 0 &&
        offsetRes.data.nextOffset === null &&
        offsetRecorded.length === 1 &&
        offsetRecorded[0]?.gteFilter === null,
      "Test 9g (Issue #17): offset-only mode executes single query with zero extra round-trips",
    );

    // Malformed / unparseable / inverted cursors fail upfront without DB queries
    const { client: badClient, recorded: badRecorded } =
      createMockHistorySupabase({
        pageQuery: { data: [], error: null, count: 0 },
      });

    const badResults = await Promise.all([
      getRepositoryClassificationHistory(badClient, {
        repositoryId: VALID_UUID_1,
        beforeEffectivePeriod: "not-a-tstzrange",
      }),
      getRepositoryClassificationHistory(badClient, {
        repositoryId: VALID_UUID_1,
        beforeEffectivePeriod: '["not-a-timestamp",)',
      }),
      getRepositoryClassificationHistory(badClient, {
        repositoryId: VALID_UUID_1,
        beforeEffectivePeriod:
          '["2026-11-22 12:00:00+00","2026-11-22 11:00:00+00")',
      }),
      getRepositoryClassificationHistory(badClient, {
        repositoryId: VALID_UUID_1,
        beforeEffectivePeriod:
          '["2026-11-22 10:00:00.123456+00","2026-11-22 10:00:00.123001+00")',
      }),
      getRepositoryClassificationHistory(badClient, {
        repositoryId: VALID_UUID_1,
        beforeEffectivePeriod:
          '["2026-11-22 10:00:00.123456+00","2026-11-22 15:30:00.123456+05:30")',
      }),
    ]);

    assert(
      badResults.every((r) => r.data === null && r.error?.code === "22P02") &&
        badRecorded.length === 0,
      "Test 9h (Issue #17): malformed, unparseable, microsecond-inverted, and cross-timezone empty cursors fail upfront with 22P02 and zero DB queries",
    );

    // Test 8 (Issue #18): Upfront cursor validation before DB access vs unrelated DB 22P02
    const invalidSchemaCursor =
      repositoryClassificationHistoryInputSchema.safeParse({
        repositoryId: VALID_UUID_1,
        beforeEffectivePeriod: "not-a-valid-tstzrange",
      });
    const blankSchemaCursor =
      repositoryClassificationHistoryInputSchema.safeParse({
        repositoryId: VALID_UUID_1,
        beforeEffectivePeriod: "   ",
      });
    const mappedUpfrontCursorErrors = badResults.map((r) =>
      mapContributionDbError(r.error ?? {}),
    );
    const { client: uuid22P02OffsetClient } = createMockHistorySupabase({
      pageQuery: {
        data: null,
        error: {
          code: "22P02",
          message: 'invalid input syntax for type uuid: "bad-repo-id"',
        },
        count: null,
      },
    });
    const dbUuid22P02OffsetRes = await getRepositoryClassificationHistory(
      uuid22P02OffsetClient,
      {
        repositoryId: VALID_UUID_1,
        limit: 20,
        offset: 0,
      },
    );
    const mappedDbUuid22P02Offset = mapContributionDbError(
      dbUuid22P02OffsetRes.error ?? {},
    );
    const { client: uuid22P02CursorClient } = createMockHistorySupabase({
      pageQuery: {
        data: null,
        error: {
          code: "22P02",
          message: 'invalid input syntax for type uuid: "bad-repo-id"',
        },
        count: null,
      },
      precedingCountQuery: { data: null, error: null, count: 1 },
    });
    const dbUuid22P02CursorRes = await getRepositoryClassificationHistory(
      uuid22P02CursorClient,
      {
        repositoryId: VALID_UUID_1,
        limit: 20,
        beforeEffectivePeriod:
          '["2026-11-22 10:00:00+00","2026-11-22 11:00:00+00")',
      },
    );
    const mappedDbUuid22P02Cursor = mapContributionDbError(
      dbUuid22P02CursorRes.error ?? {},
    );
    assert(
      !invalidSchemaCursor.success &&
        flattenZodErrors(invalidSchemaCursor.error)
          .beforeEffectivePeriod?.[0] ===
          "Invalid effective period pagination cursor." &&
        !blankSchemaCursor.success &&
        flattenZodErrors(blankSchemaCursor.error).beforeEffectivePeriod?.[0] ===
          "Invalid effective period pagination cursor." &&
        mappedUpfrontCursorErrors.every(
          (m) =>
            m.code === "validation_error" &&
            m.message === "Invalid pagination cursor.",
        ) &&
        dbUuid22P02OffsetRes.data === null &&
        dbUuid22P02OffsetRes.error?.code === "22P02" &&
        mappedDbUuid22P02Offset.code === "internal_error" &&
        mappedDbUuid22P02Offset.message === GENERIC_DB_FALLBACK_MESSAGE &&
        !mappedDbUuid22P02Offset.message.includes("bad-repo-id") &&
        dbUuid22P02CursorRes.data === null &&
        dbUuid22P02CursorRes.error?.code === "22P02" &&
        mappedDbUuid22P02Cursor.code === "internal_error" &&
        mappedDbUuid22P02Cursor.message === GENERIC_DB_FALLBACK_MESSAGE &&
        !mappedDbUuid22P02Cursor.message.includes("bad-repo-id"),
      "Test 8 (Issue #18): invalid/blank cursors fail upfront before DB access and map to validation_error, while unrelated history DB 22P02 in both offset and cursor modes maps to generic internal_error",
    );

    // Cursor anchor normalization & safety edge cases (Caveats #3, #6)
    assert(
      resolveEffectivePeriodCursorAnchor("[2026-11-22 10:00:00+00,)") ===
        '["2026-11-22 10:00:00+00","2026-11-22 10:00:00+00"]' &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00+00",infinity)',
        ) === '["2026-11-22 10:00:00+00","2026-11-22 10:00:00+00"]' &&
        resolveEffectivePeriodCursorAnchor(
          "[2026-11-22 10:00:00+00,2026-11-22 11:00:00+00)",
        ) === "[2026-11-22 10:00:00+00,2026-11-22 11:00:00+00)" &&
        resolveEffectivePeriodCursorAnchor('("2026-11-22 10:00:00+00",)') ===
          '("2026-11-22 10:00:00+00",)' &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00.123001+00","2026-11-22 10:00:00.123002+00")',
        ) ===
          '["2026-11-22 10:00:00.123001+00","2026-11-22 10:00:00.123002+00")' &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00+00","2026-11-22 10:00:00+00"]',
        ) === '["2026-11-22 10:00:00+00","2026-11-22 10:00:00+00"]' &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00+00","2026-11-22 10:00:00+00")',
        ) === null &&
        resolveEffectivePeriodCursorAnchor('["2026-11-22 10:00:00+00","")') ===
          null &&
        resolveEffectivePeriodCursorAnchor(
          '["-infinity","2026-11-22 10:00:00+00")',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00+00","-infinity")',
        ) === null &&
        resolveEffectivePeriodCursorAnchor('["2026-11-22\\"10:00:00+00",)') ===
          null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00+00","2026-11-22 11:00:00+00","extra")',
        ) === null,
      "Test 9i (Issue #17): resolveEffectivePeriodCursorAnchor handles unquoted/infinity/exclusive/sub-ms ranges and rejects degenerate/empty/quote-injection inputs",
    );

    // Non-finite limit/offset fallback for direct TS callers (Caveat #5)
    const { client: nanClient, recorded: nanRecorded } =
      createMockHistorySupabase({
        pageQuery: { data: rows.slice(0, 2), error: null, count: 2 },
      });
    const nanRes = await getRepositoryClassificationHistory(nanClient, {
      repositoryId: VALID_UUID_1,
      limit: Number.NaN,
      offset: Number.NaN,
    });
    assert(
      nanRes.error === null &&
        nanRes.data?.limit === REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE &&
        nanRes.data.offset === 0 &&
        nanRecorded[0]?.range?.from === 0 &&
        nanRecorded[0]?.range?.to === REPOSITORY_HISTORY_DEFAULT_PAGE_SIZE,
      "Test 9j (Issue #17): non-finite limit/offset parameters safely normalize to defaults instead of producing NaN ranges",
    );

    // Test 9k (PR #20 Qodo A & E): Microsecond-level inverted ranges (same timezone and cross-timezone)
    assert(
      resolveEffectivePeriodCursorAnchor(
        '["2026-11-22 10:00:00.123456+00","2026-11-22 10:00:00.123001+00")',
      ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 15:30:00.123457+05:30","2026-11-22 10:00:00.123456+00")',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 05:00:00.123457-05:00","2026-11-22 10:00:00.123456+00")',
        ) === null,
      "Test 9k (PR #20 Qodo): resolveEffectivePeriodCursorAnchor rejects microsecond-inverted ranges across UTC, +05:30, and -05:00",
    );

    // Test 9l (PR #20 Qodo B & D): Equal instants across different timezones / fractional spellings
    // and all four equal-bound bracket combinations ([t,t), (t,t], (t,t) rejected; [t,t] accepted)
    assert(
      resolveEffectivePeriodCursorAnchor(
        '["2026-11-22 10:00:00.123456+00","2026-11-22 15:30:00.123456+05:30")',
      ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '("2026-11-22 10:00:00.123456+00","2026-11-22 05:00:00.123456-05:00"]',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '("2026-11-22 10:00:00.123456+00","2026-11-22 15:30:00.123456+05:30")',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00.5+00","2026-11-22 10:00:00.500000+00")',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '("2026-11-22 10:00:00+00","2026-11-22 10:00:00+00"]',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '("2026-11-22 10:00:00+00","2026-11-22 10:00:00+00")',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00.123456+00","2026-11-22 15:30:00.123456+05:30"]',
        ) ===
          '["2026-11-22 10:00:00.123456+00","2026-11-22 15:30:00.123456+05:30"]',
      "Test 9l (PR #20 Qodo): equal instants across timezones/fractional spellings reject [t,t), (t,t], (t,t) as empty and accept [t,t]",
    );

    // Test 9m (PR #20 Qodo C & E): Valid sub-millisecond intervals across UTC, +05:30, and -05:00
    assert(
      resolveEffectivePeriodCursorAnchor(
        '["2026-11-22 10:00:00.123001+00","2026-11-22 10:00:00.123002+00")',
      ) ===
        '["2026-11-22 10:00:00.123001+00","2026-11-22 10:00:00.123002+00")' &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 15:30:00.123456+05:30","2026-11-22 05:00:00.123457-05:00")',
        ) ===
          '["2026-11-22 15:30:00.123456+05:30","2026-11-22 05:00:00.123457-05:00")' &&
        resolveEffectivePeriodCursorAnchor(
          '("2026-11-22 10:00:00.123456+00","2026-11-22 10:00:00.123457+00")',
        ) ===
          '("2026-11-22 10:00:00.123456+00","2026-11-22 10:00:00.123457+00")',
      "Test 9m (PR #20 Qodo): valid 1-microsecond intervals across UTC, +05:30, and -05:00 are accepted under all non-empty bracket forms",
    );

    // Test 9n (PR #20 Qodo): parseTimestampMicros PostgreSQL calendar, rint rounding/carry, and TZ ceiling parity
    assert(
      parseTimestampMicros("2026-11-22 10:00:00.1234564+00") ===
        parseTimestampMicros("2026-11-22 10:00:00.123456+00") &&
        parseTimestampMicros("2026-11-22 10:00:00.1234565+00") ===
          parseTimestampMicros("2026-11-22 10:00:00.123456+00") &&
        parseTimestampMicros("2026-11-22 10:00:00.1234555+00") ===
          parseTimestampMicros("2026-11-22 10:00:00.123456+00") &&
        parseTimestampMicros("2026-11-22 10:00:00.9999995+00") ===
          parseTimestampMicros("2026-11-22 10:00:01.000000+00") &&
        parseTimestampMicros("2026-11-22 15:30:00+0530") ===
          parseTimestampMicros("2026-11-22 15:30:00+05:30:00") &&
        parseTimestampMicros("2024-02-29 12:00:00Z") !== null &&
        parseTimestampMicros("2026-02-29 12:00:00Z") === null &&
        parseTimestampMicros("2026-04-31 12:00:00Z") === null &&
        parseTimestampMicros("0000-01-01 00:00:00Z") === null &&
        parseTimestampMicros("2026-11-22 10:00:00+15:00") !== null &&
        parseTimestampMicros("2026-11-22 10:00:00+15:30") === null &&
        parseTimestampMicros("2026-11-22 10:00:00+16:00") === null,
      "Test 9n (PR #20 Qodo): parseTimestampMicros matches PostgreSQL rint half-to-even rounding, second carry, calendar bounds, and ±15:00 TZ ceiling",
    );

    // Test 9o (Issue #29): non-breaking spaces (\u00a0) inside cursor timestamps must
    // reject up front with the invalid-cursor validation error, never reaching
    // PostgreSQL timestamptz_in (SQLSTATE 22007 -> generic internal_error)
    assert(
      resolveEffectivePeriodCursorAnchor(
        '["2026-11-22 10:00:00\u00a0+00",)',
      ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22\u00a010:00:00+00",)',
        ) === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00+00","2026-11-22 11:00:00\u00a0+00")',
        ) === null &&
        parseTimestampMicros("2026-11-22 10:00:00\u00a0+00") === null &&
        parseTimestampMicros("2026-11-22\u00a010:00:00+00") === null &&
        parseTimestampMicros("2026-11-22 10:00:00+00") !== null &&
        parseTimestampMicros("2026-11-22 10:00:00 +00") !== null,
      "Test 9o (Issue #29): non-breaking spaces anywhere inside a cursor timestamp reject up front (invalid-cursor validation error), while plain ASCII spacing still parses",
    );

    // Test 9p (Issue #30): mixed/malformed timezone offsets must reject up front
    // instead of reaching PostgreSQL DecodeTimezone (SQLSTATE 22009), while every
    // complete PostgreSQL-accepted offset form still parses
    assert(
      parseTimestampMicros("2026-11-22 10:00:00+0530:00") === null &&
        parseTimestampMicros("2026-11-22 10:00:00+05:300") === null &&
        parseTimestampMicros("2026-11-22 10:00:00+05:") === null &&
        parseTimestampMicros("2026-11-22 10:00:00+05:3") === null &&
        resolveEffectivePeriodCursorAnchor(
          '["2026-11-22 10:00:00+0530:00",)',
        ) === null &&
        parseTimestampMicros("2026-11-22 10:00:00+0530") !== null &&
        parseTimestampMicros("2026-11-22 10:00:00+05:30") !== null &&
        parseTimestampMicros("2026-11-22 10:00:00+05:30:00") !== null &&
        parseTimestampMicros("2026-11-22 10:00:00+053000") !== null &&
        parseTimestampMicros("2026-11-22 10:00:00+05") !== null &&
        parseTimestampMicros("2026-11-22 10:00:00Z") !== null,
      "Test 9p (Issue #30): mixed timezone offsets like +0530:00 reject up front (invalid-cursor validation error) while Z, ±HH, ±HHMM, ±HHMMSS, ±HH:MM and ±HH:MM:SS all still parse",
    );
  }
}

function runCompletedClaimStateTests() {
  const completedMine = deriveIssueClaimState({
    status: "completed",
    expiresAt: "2026-12-30T00:00:00Z",
    isOwnClaim: true,
  });
  const completedOther = deriveIssueClaimState({
    status: "completed",
    expiresAt: "2026-12-30T00:00:00Z",
    isOwnClaim: false,
  });
  assert(
    completedMine.state === "completed_mine" &&
      !completedMine.isExpiredActive &&
      completedOther.state === "completed_other" &&
      !completedOther.isExpiredActive,
    "deriveIssueClaimState maps completed claims to completed_mine and completed_other",
  );

  const selected = selectCurrentIssueClaims([
    {
      id: "old",
      status: "completed" as const,
      claimedAt: "2026-12-01T00:00:00Z",
      endedAt: "2026-12-05T00:00:00Z",
    },
    {
      id: "latest",
      status: "completed" as const,
      claimedAt: "2026-12-06T00:00:00Z",
      endedAt: "2026-12-10T00:00:00Z",
    },
  ]);
  assert(
    selected.activeClaim === null && selected.completedClaim?.id === "latest",
    "selectCurrentIssueClaims picks the most recently ended completed claim",
  );

  const preferActive = selectCurrentIssueClaims([
    {
      id: "done",
      status: "completed" as const,
      claimedAt: "2026-12-01T00:00:00Z",
      endedAt: "2026-12-05T00:00:00Z",
    },
    {
      id: "live",
      status: "active" as const,
      claimedAt: "2026-12-06T00:00:00Z",
      endedAt: null,
    },
  ]);
  assert(
    preferActive.activeClaim?.id === "live" &&
      preferActive.completedClaim?.id === "done",
    "selectCurrentIssueClaims returns both active and latest completed claims",
  );

  const openRepo = { isArchived: false, isDeleted: false };
  assert(
    !isIssueAvailableToClaim({
      status: "open",
      claimState: "completed_mine",
      repository: openRepo,
    }) &&
      !isIssueAvailableToClaim({
        status: "open",
        claimState: "completed_other",
        repository: openRepo,
      }) &&
      isIssueAvailableToClaim({
        status: "open",
        claimState: "unclaimed",
        repository: openRepo,
      }) &&
      isIssueAvailableToClaim({
        status: "open",
        claimState: "stale_reclaimable",
        repository: openRepo,
      }),
    "isIssueAvailableToClaim excludes completed issues even while status is open",
  );
}

async function main() {
  runCompletedClaimStateTests();
  await runHistoryQueryUnitTests();

  console.log(
    `\n=== F11 UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
  );
  if (failed > 0) {
    process.exit(1);
  }
}

void main();
