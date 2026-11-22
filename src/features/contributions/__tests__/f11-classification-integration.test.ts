/**
 * F11 Live Supabase + PostgREST Integration Regression Test
 *
 * Exercises the ACTUAL production query strategy end-to-end against local
 * Supabase PostgREST (`max_rows = 1000`), PostgreSQL 17, and RLS (`authenticated`
 * role via anon key + real JWT, zero service-role usage):
 * - `getCuratedIssuesWithClient` (S08 Learner Issue Bank)
 * - `getRepositoriesGovernanceWithClient` (W05 Staff Governance)
 * - `getRepositoryClassificationStates` (shared per-repo RPC batcher)
 * - `getRepositoryClassificationHistory` (per-repo paginated history)
 *
 * Run via: `./supabase/tests/concurrency/f11_classification_integration.sh`
 */

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getCuratedIssuesWithClient } from "../queries/get-curated-issues";
import { getRepositoriesGovernanceWithClient } from "../queries/get-repositories-governance";
import {
  getRepositoryClassificationHistory,
  getRepositoryClassificationStates,
} from "../queries/get-repository-classifications";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const TEST_USER_EMAIL = process.env.F11_INT_EMAIL ?? "f11-class-int@test.local";
const TEST_USER_PASSWORD = process.env.F11_INT_PASSWORD ?? "VedamTestPass123!";

// Deterministic fixture UUIDs seeded by f11_classification_integration.sh
const REPO_A_OLD_VERIFIED = "22000000-0000-0000-0000-000000002201";
const REPO_B_HIGH_VOLUME = "22000000-0000-0000-0000-000000002202";
const REPO_C_FUTURE_ONLY = "22000000-0000-0000-0000-000000002203";
const REPO_D_MULTI_FUTURE = "22000000-0000-0000-0000-000000002204";
const REPO_E_EXPIRED_REVOKED = "22000000-0000-0000-0000-000000002205";
const REPO_F_EMPTY_HISTORY = "22000000-0000-0000-0000-000000002206";
const REPO_G_EXPIRED_LISTED = "22000000-0000-0000-0000-000000002207";

const ISSUE_REPO_A = "22000000-0000-0000-0000-000000002241";
const ISSUE_REPO_B = "22000000-0000-0000-0000-000000002242";
const ISSUE_REPO_C = "22000000-0000-0000-0000-000000002243";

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

async function main() {
  if (!SUPABASE_ANON_KEY) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_ANON_KEY; run via f11_classification_integration.sh",
    );
    process.exit(2);
  }

  console.log(
    "=== F11 LIVE POSTGREST + RLS CLASSIFICATION INTEGRATION TESTS ===",
  );

  // 1. Anon client must be denied from executing resolve_repository_classifications
  const anonClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const anonRpc = await anonClient.rpc("resolve_repository_classifications", {
    p_repository_ids: [REPO_A_OLD_VERIFIED],
  });
  assert(
    Boolean(anonRpc.error),
    `anon client is denied access to resolve_repository_classifications (${anonRpc.error?.code ?? "ok"})`,
  );

  // 2. Authenticate as a real local user via anon key (RLS enforced, zero service role)
  const authClient = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const signIn = await authClient.auth.signInWithPassword({
    email: TEST_USER_EMAIL,
    password: TEST_USER_PASSWORD,
  });
  if (signIn.error || !signIn.data.session) {
    console.error(
      `Failed to authenticate local test user: ${signIn.error?.message ?? "no session"}`,
    );
    process.exit(2);
  }

  const nowMs = Date.now();

  // 3. S08 Learner Query (`getCuratedIssuesWithClient`) — Qodo 1,200+ row scenario
  const s08 = await getCuratedIssuesWithClient(authClient, [], true, nowMs);
  assert(
    !s08.error,
    `S08 getCuratedIssuesWithClient succeeded (${s08.error ?? "ok"})`,
  );

  const issueA = s08.issues.find((i) => i.id === ISSUE_REPO_A);
  const issueB = s08.issues.find((i) => i.id === ISSUE_REPO_B);
  const issueC = s08.issues.find((i) => i.id === ISSUE_REPO_C);

  assert(
    Boolean(issueA) &&
      issueA?.repository.category === "verified" &&
      issueA?.repository.eligibilityEffectiveFrom !== null,
    "S08 Qodo regression: Repo A curated issue resolves 'verified' despite 1,201 newer classifications on Repo B",
  );
  assert(
    Boolean(issueB) && issueB?.repository.category === "practice",
    "S08 resolves Repo B current classification ('practice') alongside 1,200 expired records",
  );
  assert(
    Boolean(issueC) && issueC?.repository.category === null,
    "S08 keeps Repo C unclassified while only a future-scheduled verified period exists",
  );

  // 4. W05 Staff Governance Query (`getRepositoriesGovernanceWithClient`)
  const w05 = await getRepositoriesGovernanceWithClient(
    authClient,
    [{ role: "technical_lead", scope_type: "global", scope_id: null }],
    nowMs,
  );
  assert(
    !w05.error,
    `W05 getRepositoriesGovernanceWithClient succeeded (${w05.error ?? "ok"})`,
  );

  const byId = new Map(w05.repositories.map((r) => [r.id, r]));
  const repoA = byId.get(REPO_A_OLD_VERIFIED);
  const repoB = byId.get(REPO_B_HIGH_VOLUME);
  const repoC = byId.get(REPO_C_FUTURE_ONLY);
  const repoD = byId.get(REPO_D_MULTI_FUTURE);
  const repoE = byId.get(REPO_E_EXPIRED_REVOKED);
  const repoF = byId.get(REPO_F_EMPTY_HISTORY);
  const repoG = byId.get(REPO_G_EXPIRED_LISTED);

  assert(
    repoA?.currentClassification?.category === "verified" &&
      repoA?.currentClassification?.lifecycleStatus === "current" &&
      repoA?.scheduledClassification === null &&
      repoA?.historyCount === 1 &&
      repoA?.revocationCount === 0,
    "W05 Qodo regression: Repo A resolves current 'verified' with exact counts despite >1,200 newer rows elsewhere",
  );
  assert(
    repoB?.currentClassification?.category === "practice" &&
      repoB?.scheduledClassification === null &&
      repoB?.historyCount === 1201 &&
      repoB?.revocationCount === 0,
    "W05 Repo B resolves current 'practice' and exact historyCount = 1,201",
  );
  assert(
    repoC?.currentClassification === null &&
      repoC?.scheduledClassification?.category === "verified" &&
      repoC?.scheduledClassification?.lifecycleStatus === "scheduled" &&
      repoC?.historyCount === 1,
    "W05 Repo C separates future-only scheduled classification from null current classification",
  );
  assert(
    repoD?.currentClassification?.category === "verified" &&
      repoD?.currentClassification?.lifecycleStatus ===
        "current_revocation_scheduled" &&
      repoD?.scheduledClassification?.category === "listed" &&
      repoD?.historyCount === 3 &&
      repoD?.revocationCount === 1,
    "W05 Repo D resolves current verified (revocation scheduled) and earliest scheduled 'listed' (not later 'practice')",
  );
  assert(
    repoE?.currentClassification === null &&
      repoE?.scheduledClassification === null &&
      repoE?.historyCount === 1 &&
      repoE?.revocationCount === 1,
    "W05 Repo E expired revoked period yields null current/scheduled and revocationCount = 1",
  );
  assert(
    repoF?.currentClassification === null &&
      repoF?.scheduledClassification === null &&
      repoF?.historyCount === 0 &&
      repoF?.revocationCount === 0,
    "W05 Repo F empty history yields null current/scheduled and zero counts",
  );
  assert(
    repoG?.currentClassification === null &&
      repoG?.scheduledClassification === null &&
      repoG?.historyCount === 1 &&
      repoG?.revocationCount === 0,
    "W05 Repo G expired non-revoked period yields null current/scheduled and revocationCount = 0",
  );

  // 5. Temporal transition checks via shared `getRepositoryClassificationStates`
  const plusFourDaysMs = nowMs + 4 * 24 * 60 * 60 * 1000;
  const futureStates = await getRepositoryClassificationStates(
    authClient,
    [REPO_C_FUTURE_ONLY, REPO_D_MULTI_FUTURE],
    plusFourDaysMs,
  );
  assert(
    !futureStates.error &&
      futureStates.data.get(REPO_C_FUTURE_ONLY)?.current?.category ===
        "verified" &&
      futureStates.data.get(REPO_C_FUTURE_ONLY)?.scheduled === null &&
      futureStates.data.get(REPO_D_MULTI_FUTURE)?.current?.category ===
        "listed" &&
      futureStates.data.get(REPO_D_MULTI_FUTURE)?.scheduled?.category ===
        "practice",
    "getRepositoryClassificationStates transitions Repo C and Repo D accurately at future evaluation timestamp",
  );

  // 6. Per-repository paginated history (`getRepositoryClassificationHistory`)
  const page1 = await getRepositoryClassificationHistory(authClient, {
    repositoryId: REPO_B_HIGH_VOLUME,
    limit: 20,
    offset: 0,
    nowMs,
  });
  const page2 = await getRepositoryClassificationHistory(authClient, {
    repositoryId: REPO_B_HIGH_VOLUME,
    limit: 20,
    offset: 20,
    nowMs,
  });
  const deepPage = await getRepositoryClassificationHistory(authClient, {
    repositoryId: REPO_B_HIGH_VOLUME,
    limit: 20,
    offset: 1190,
    nowMs,
  });

  const p1Ids = new Set((page1.data?.items ?? []).map((item) => item.id));
  const overlap = (page2.data?.items ?? []).some((item) => p1Ids.has(item.id));
  const p1LastStart = Date.parse(
    page1.data?.items[page1.data.items.length - 1]?.effectiveStart ?? "",
  );
  const p2FirstStart = Date.parse(page2.data?.items[0]?.effectiveStart ?? "");

  assert(
    !page1.error &&
      page1.data?.items.length === 20 &&
      page1.data.totalCount === 1201 &&
      page1.data.offset === 0 &&
      page1.data.remainingOlderCount === 1181 &&
      page1.data.hasMore === true &&
      page1.data.nextOffset === 20 &&
      page1.data.items[0]?.category === "practice" &&
      page1.data.items[0]?.lifecycleStatus === "current" &&
      page1.data.offset +
        page1.data.items.length +
        page1.data.remainingOlderCount ===
        page1.data.totalCount &&
      page1.data.nextOffset + page1.data.remainingOlderCount ===
        page1.data.totalCount,
    "Repo B history page 1 returns 20 items, totalCount = 1201, hasMore = true, starting with current practice",
  );
  assert(
    !page2.error &&
      page2.data?.items.length === 20 &&
      page2.data.totalCount === 1201 &&
      page2.data.offset === 20 &&
      page2.data.remainingOlderCount === 1161 &&
      page2.data.hasMore === true &&
      page2.data.nextOffset === 40 &&
      !overlap &&
      p1LastStart > p2FirstStart &&
      page2.data.offset +
        page2.data.items.length +
        page2.data.remainingOlderCount ===
        page2.data.totalCount &&
      page2.data.nextOffset + page2.data.remainingOlderCount ===
        page2.data.totalCount,
    "Repo B history page 2 has zero overlap with page 1 and strictly descending effectiveStart ordering",
  );
  assert(
    !deepPage.error &&
      deepPage.data?.items.length === 11 &&
      deepPage.data.totalCount === 1201 &&
      deepPage.data.offset === 1190 &&
      deepPage.data.remainingOlderCount === 0 &&
      deepPage.data.hasMore === false &&
      deepPage.data.nextOffset === null &&
      deepPage.data.nextBeforeEffectivePeriod === null &&
      deepPage.data.offset +
        deepPage.data.items.length +
        deepPage.data.remainingOlderCount ===
        deepPage.data.totalCount,
    "Repo B deep pagination past row 1,000 (offset 1190) returns exact final 11 items and hasMore = false",
  );

  // 6b. Issue #17 regression tests: cursor-only pagination, stale-offset drift,
  // multiple concurrent appends, terminal cursor, empty repo, invalid cursor,
  // and limit = 1 open-ended cursor stability.
  const expectedPage2Ids = (page2.data?.items ?? []).map((item) => item.id);
  const expectedPage3Preview = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 20,
      offset: 40,
      nowMs,
    },
  );
  const expectedPage3Ids = (expectedPage3Preview.data?.items ?? []).map(
    (item) => item.id,
  );
  assert(
    !expectedPage3Preview.error && expectedPage3Ids.length === 20,
    "Repo B baseline offset page 3 resolves 20 expected items for continuity verification",
  );

  // Test 1: Cursor-only pagination (offset omitted -> schema default 0)
  const cursorOnlyPage2 = await getRepositoryClassificationHistory(authClient, {
    repositoryId: REPO_B_HIGH_VOLUME,
    limit: 20,
    beforeEffectivePeriod: page1.data?.nextBeforeEffectivePeriod ?? null,
    nowMs,
  });
  const cursorOnlyPage2Ids = (cursorOnlyPage2.data?.items ?? []).map(
    (item) => item.id,
  );
  assert(
    !cursorOnlyPage2.error &&
      cursorOnlyPage2Ids.length === 20 &&
      cursorOnlyPage2Ids.every((id, idx) => id === expectedPage2Ids[idx]) &&
      !cursorOnlyPage2Ids.some((id) => p1Ids.has(id)) &&
      cursorOnlyPage2.data?.totalCount === 1201 &&
      cursorOnlyPage2.data?.offset === 20 &&
      cursorOnlyPage2.data?.nextOffset === 40 &&
      cursorOnlyPage2.data?.remainingOlderCount === 1161 &&
      cursorOnlyPage2.data?.hasMore === true &&
      cursorOnlyPage2.data.offset +
        cursorOnlyPage2.data.items.length +
        cursorOnlyPage2.data.remainingOlderCount ===
        cursorOnlyPage2.data.totalCount &&
      cursorOnlyPage2.data.nextOffset +
        cursorOnlyPage2.data.remainingOlderCount ===
        cursorOnlyPage2.data.totalCount,
    "Test 1 (Issue #17): Cursor-only history request (offset omitted) returns exact page 2 items with totalCount=1201, offset=20, nextOffset=40, remainingOlderCount=1161",
  );

  // Test 2: Append 1 new classification concurrently, then request page 2 with stale offset=20
  const appendRes = await authClient.rpc("classify_repository", {
    p_repository_id: REPO_B_HIGH_VOLUME,
    p_category: "listed",
    p_reason: "Concurrent reclassification #1 while viewing page 1",
    p_effective_from: new Date(nowMs + 5_000).toISOString(),
  });
  assert(
    !appendRes.error && Boolean(appendRes.data),
    `Appended new classification #1 to Repo B mid-pagination (${appendRes.error?.message ?? "ok"})`,
  );

  const cursorPage2 = await getRepositoryClassificationHistory(authClient, {
    repositoryId: REPO_B_HIGH_VOLUME,
    limit: 20,
    offset: page1.data?.items.length ?? 20,
    beforeEffectivePeriod: page1.data?.nextBeforeEffectivePeriod ?? null,
    nowMs,
  });
  const cursorPage2Ids = (cursorPage2.data?.items ?? []).map((item) => item.id);

  assert(
    !cursorPage2.error &&
      cursorPage2Ids.length === 20 &&
      cursorPage2Ids.every((id, idx) => id === expectedPage2Ids[idx]) &&
      !cursorPage2Ids.some((id) => p1Ids.has(id)) &&
      cursorPage2.data?.totalCount === 1202 &&
      cursorPage2.data?.offset === 21 &&
      cursorPage2.data?.nextOffset === 41 &&
      cursorPage2.data?.remainingOlderCount === 1161 &&
      cursorPage2.data?.hasMore === true &&
      cursorPage2.data.offset +
        cursorPage2.data.items.length +
        cursorPage2.data.remainingOlderCount ===
        cursorPage2.data.totalCount &&
      cursorPage2.data.nextOffset + cursorPage2.data.remainingOlderCount ===
        cursorPage2.data.totalCount,
    "Test 2 (Issue #17): Stale offset (20) after concurrent append returns exact next 20 items and updated DB counts (totalCount=1202, offset=21, nextOffset=41, remainingOlderCount=1161)",
  );

  const offsetFollowupAfterDrift = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 20,
      offset: cursorPage2.data?.nextOffset ?? 0,
      nowMs,
    },
  );
  const followupPage3Ids = (offsetFollowupAfterDrift.data?.items ?? []).map(
    (item) => item.id,
  );
  assert(
    !offsetFollowupAfterDrift.error &&
      followupPage3Ids.length === 20 &&
      followupPage3Ids.every((id, idx) => id === expectedPage3Ids[idx]) &&
      !followupPage3Ids.some((id) => cursorPage2Ids.includes(id)),
    "Test 2b (Issue #17): Offset continuation using updated nextOffset=41 lands on page 3 with zero duplicates or skips",
  );

  // Test 3: Append a second classification and issue a cursor-only request (offset omitted)
  const appendRes2 = await authClient.rpc("classify_repository", {
    p_repository_id: REPO_B_HIGH_VOLUME,
    p_category: "verified",
    p_reason: "Concurrent reclassification #2 while viewing page 1",
    p_effective_from: new Date(nowMs + 10_000).toISOString(),
  });
  assert(
    !appendRes2.error && Boolean(appendRes2.data),
    `Appended new classification #2 to Repo B mid-pagination (${appendRes2.error?.message ?? "ok"})`,
  );

  const cursorOnlyAfterAppends = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 20,
      beforeEffectivePeriod: page1.data?.nextBeforeEffectivePeriod ?? null,
      nowMs,
    },
  );
  const cursorOnlyAfterAppendsIds = (
    cursorOnlyAfterAppends.data?.items ?? []
  ).map((item) => item.id);
  assert(
    !cursorOnlyAfterAppends.error &&
      cursorOnlyAfterAppendsIds.length === 20 &&
      cursorOnlyAfterAppendsIds.every(
        (id, idx) => id === expectedPage2Ids[idx],
      ) &&
      cursorOnlyAfterAppends.data?.totalCount === 1203 &&
      cursorOnlyAfterAppends.data?.offset === 22 &&
      cursorOnlyAfterAppends.data?.nextOffset === 42 &&
      cursorOnlyAfterAppends.data?.remainingOlderCount === 1161 &&
      cursorOnlyAfterAppends.data?.hasMore === true &&
      cursorOnlyAfterAppends.data.offset +
        cursorOnlyAfterAppends.data.items.length +
        cursorOnlyAfterAppends.data.remainingOlderCount ===
        cursorOnlyAfterAppends.data.totalCount &&
      cursorOnlyAfterAppends.data.nextOffset +
        cursorOnlyAfterAppends.data.remainingOlderCount ===
        cursorOnlyAfterAppends.data.totalCount,
    "Test 3 (Issue #17): Cursor-only request after multiple concurrent appends preserves exact items and derives totalCount=1203, offset=22, nextOffset=42",
  );

  // Test 4: Terminal cursor older than all existing records on Repo A (1 row)
  const terminalCursorRes = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_A_OLD_VERIFIED,
      limit: 20,
      beforeEffectivePeriod:
        '["2020-01-01 00:00:00+00","2020-01-02 00:00:00+00")',
      nowMs,
    },
  );
  assert(
    !terminalCursorRes.error &&
      terminalCursorRes.data?.items.length === 0 &&
      terminalCursorRes.data.totalCount === 1 &&
      terminalCursorRes.data.offset === 1 &&
      terminalCursorRes.data.remainingOlderCount === 0 &&
      terminalCursorRes.data.hasMore === false &&
      terminalCursorRes.data.nextOffset === null &&
      terminalCursorRes.data.nextBeforeEffectivePeriod === null,
    "Test 4 (Issue #17): Terminal cursor older than all Repo A rows returns 0 items, totalCount=1, offset=1, hasMore=false, nextOffset=null",
  );

  // Test 5: Empty repository with valid cursor
  const emptyRepoCursorRes = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_F_EMPTY_HISTORY,
      limit: 20,
      beforeEffectivePeriod: page1.data?.nextBeforeEffectivePeriod ?? null,
      nowMs,
    },
  );
  assert(
    !emptyRepoCursorRes.error &&
      emptyRepoCursorRes.data?.items.length === 0 &&
      emptyRepoCursorRes.data.totalCount === 0 &&
      emptyRepoCursorRes.data.offset === 0 &&
      emptyRepoCursorRes.data.remainingOlderCount === 0 &&
      emptyRepoCursorRes.data.hasMore === false &&
      emptyRepoCursorRes.data.nextOffset === null &&
      emptyRepoCursorRes.data.nextBeforeEffectivePeriod === null,
    "Test 5 (Issue #17): Empty repository with valid cursor returns 0 items and all-zero metadata cleanly",
  );

  // Test 8: limit = 1 with an open-ended period cursor, before and after closing it
  const limit1Page1 = await getRepositoryClassificationHistory(authClient, {
    repositoryId: REPO_B_HIGH_VOLUME,
    limit: 1,
    offset: 0,
    nowMs,
  });
  const limit1Cursor = limit1Page1.data?.nextBeforeEffectivePeriod ?? null;
  const limit1Item1 = limit1Page1.data?.items[0] ?? null;
  assert(
    !limit1Page1.error &&
      limit1Page1.data?.items.length === 1 &&
      limit1Item1?.effectiveEnd === null &&
      limit1Page1.data.totalCount === 1203 &&
      limit1Page1.data.offset === 0 &&
      limit1Page1.data.nextOffset === 1 &&
      limit1Page1.data.remainingOlderCount === 1202 &&
      limit1Page1.data.hasMore === true &&
      Boolean(limit1Cursor && limit1Cursor.endsWith(",)")),
    "Test 8a (Issue #17): limit=1 page 1 returns the open-ended row with exact metadata and open-ended cursor",
  );

  const limit1Page2NoWrite = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 1,
      beforeEffectivePeriod: limit1Cursor,
      nowMs,
    },
  );
  const limit1Item2 = limit1Page2NoWrite.data?.items[0] ?? null;
  assert(
    !limit1Page2NoWrite.error &&
      limit1Page2NoWrite.data?.items.length === 1 &&
      Boolean(limit1Item2 && limit1Item2.id !== limit1Item1?.id) &&
      limit1Page2NoWrite.data.totalCount === 1203 &&
      limit1Page2NoWrite.data.offset === 1 &&
      limit1Page2NoWrite.data.nextOffset === 2 &&
      limit1Page2NoWrite.data.remainingOlderCount === 1201 &&
      limit1Page2NoWrite.data.hasMore === true,
    "Test 8b (Issue #17): limit=1 cursor-only page 2 without concurrent writes returns item 2 cleanly",
  );

  const closeOpenAppendRes = await authClient.rpc("classify_repository", {
    p_repository_id: REPO_B_HIGH_VOLUME,
    p_category: "practice",
    p_reason:
      "Concurrent reclassification closing open-ended limit=1 cursor row",
    p_effective_from: new Date(nowMs + 15_000).toISOString(),
  });
  assert(
    !closeOpenAppendRes.error && Boolean(closeOpenAppendRes.data),
    `Closed open-ended row via classify_repository (${closeOpenAppendRes.error?.message ?? "ok"})`,
  );

  const limit1Page2AfterClose = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 1,
      beforeEffectivePeriod: limit1Cursor,
      nowMs,
    },
  );
  const limit1Item2AfterClose = limit1Page2AfterClose.data?.items[0] ?? null;
  assert(
    !limit1Page2AfterClose.error &&
      limit1Page2AfterClose.data?.items.length === 1 &&
      limit1Item2AfterClose?.id === limit1Item2?.id &&
      limit1Item2AfterClose?.id !== limit1Item1?.id &&
      limit1Page2AfterClose.data.totalCount === 1204 &&
      limit1Page2AfterClose.data.offset === 2 &&
      limit1Page2AfterClose.data.nextOffset === 3 &&
      limit1Page2AfterClose.data.remainingOlderCount === 1201 &&
      limit1Page2AfterClose.data.hasMore === true,
    "Test 8c (Issue #17): limit=1 cursor-only page 2 after open-ended cursor row closes returns item 2 without duplicating closed item 1 (totalCount=1204, offset=2, nextOffset=3)",
  );

  // 6c. Malformed cursor and cross-repository cursor isolation checks
  const malformedCursorRes = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 20,
      beforeEffectivePeriod: "not-a-valid-tstzrange",
      nowMs,
    },
  );
  assert(
    Boolean(malformedCursorRes.error) && malformedCursorRes.data === null,
    `Malformed keyset cursor fails safely without throwing (${malformedCursorRes.error?.code ?? "err"})`,
  );

  const malformedRangeTimestampRes = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 20,
      beforeEffectivePeriod: '["not-a-timestamp",)',
      nowMs,
    },
  );
  assert(
    malformedRangeTimestampRes.error?.code === "22P02" &&
      malformedRangeTimestampRes.data === null,
    `Test 7 (Issue #17): Unparseable timestamp inside tstzrange brackets is rejected upfront with 22P02 (${malformedRangeTimestampRes.error?.code ?? "err"})`,
  );

  const microsecondInvertedCursorRes = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 20,
      beforeEffectivePeriod:
        '["2026-11-22 10:00:00.123456+00","2026-11-22 10:00:00.123001+00")',
      nowMs,
    },
  );
  const crossTimezoneEmptyCursorRes = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_B_HIGH_VOLUME,
      limit: 20,
      beforeEffectivePeriod:
        '["2026-11-22 10:00:00.123456+00","2026-11-22 15:30:00.123456+05:30")',
      nowMs,
    },
  );
  assert(
    microsecondInvertedCursorRes.error?.code === "22P02" &&
      microsecondInvertedCursorRes.data === null &&
      crossTimezoneEmptyCursorRes.error?.code === "22P02" &&
      crossTimezoneEmptyCursorRes.data === null,
    `Test 7b (PR #20 Qodo): Microsecond-inverted and cross-timezone empty cursors are rejected upfront with 22P02 before hitting PostgreSQL (${microsecondInvertedCursorRes.error?.code ?? "err"} / ${crossTimezoneEmptyCursorRes.error?.code ?? "err"})`,
  );

  const crossRepoCursorRes = await getRepositoryClassificationHistory(
    authClient,
    {
      repositoryId: REPO_A_OLD_VERIFIED,
      limit: 20,
      beforeEffectivePeriod: page1.data?.nextBeforeEffectivePeriod ?? null,
      nowMs,
    },
  );
  assert(
    !crossRepoCursorRes.error &&
      (crossRepoCursorRes.data?.items ?? []).every(
        (item) => item.repositoryId === REPO_A_OLD_VERIFIED,
      ),
    "A cursor from Repo B can never leak or return records belonging to another repository",
  );

  // 7. Single-repo history lifecycle checks (revoked, expired, empty, multi-future)
  const [histD, histE, histF, histG] = await Promise.all([
    getRepositoryClassificationHistory(authClient, {
      repositoryId: REPO_D_MULTI_FUTURE,
      limit: 20,
      offset: 0,
      nowMs,
    }),
    getRepositoryClassificationHistory(authClient, {
      repositoryId: REPO_E_EXPIRED_REVOKED,
      limit: 20,
      offset: 0,
      nowMs,
    }),
    getRepositoryClassificationHistory(authClient, {
      repositoryId: REPO_F_EMPTY_HISTORY,
      limit: 20,
      offset: 0,
      nowMs,
    }),
    getRepositoryClassificationHistory(authClient, {
      repositoryId: REPO_G_EXPIRED_LISTED,
      limit: 20,
      offset: 0,
      nowMs,
    }),
  ]);

  assert(
    !histD.error &&
      histD.data?.items.length === 3 &&
      histD.data.items[0]?.category === "practice" &&
      histD.data.items[0]?.lifecycleStatus === "scheduled" &&
      histD.data.items[1]?.category === "listed" &&
      histD.data.items[1]?.lifecycleStatus === "scheduled" &&
      histD.data.items[2]?.category === "verified" &&
      histD.data.items[2]?.lifecycleStatus === "current_revocation_scheduled",
    "Repo D history orders newest effective periods first and labels scheduled + current_revocation_scheduled accurately",
  );
  assert(
    !histE.error &&
      histE.data?.items.length === 1 &&
      histE.data.items[0]?.lifecycleStatus === "revoked" &&
      histE.data.hasMore === false,
    "Repo E history labels ended revocation as 'revoked'",
  );
  assert(
    !histG.error &&
      histG.data?.items.length === 1 &&
      histG.data.items[0]?.lifecycleStatus === "expired" &&
      histG.data.hasMore === false,
    "Repo G history labels ended non-revocation as 'expired'",
  );
  assert(
    !histF.error &&
      histF.data?.items.length === 0 &&
      histF.data.totalCount === 0 &&
      histF.data.hasMore === false,
    "Repo F empty history returns 0 items, totalCount = 0, hasMore = false",
  );

  console.log(
    `\n=== F11 LIVE INTEGRATION SUMMARY: ${passed} passed, ${failed} failed ===`,
  );
  if (failed > 0) {
    process.exit(1);
  }
}

void main();
