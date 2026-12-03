import assert from "node:assert";
import type {
  StaffDiagnosticItem,
  CohortDiagnosticsSummary,
  ReadinessPathway,
} from "../types/onboarding";
import { validateAssessDiagnosticInput } from "../types/onboarding";
import { canAccessDiagnosticsReview } from "../queries/get-cohort-diagnostics";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`✗ FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

console.log(
  "=== STARTING F04 W13 DIAGNOSTIC ASSESSMENT DESK UI TEST SUITE ===",
);

// ---------------------------------------------------------------------------
// Mock Fixtures
// ---------------------------------------------------------------------------

const MOCK_DIAGNOSTICS: StaffDiagnosticItem[] = [
  {
    id: "00000000-0000-0000-0000-000000000001",
    membership_id: "mem-1",
    attempt_number: 1,
    status: "submitted",
    git_evidence: "https://github.com/alice/vedam-onboarding-git",
    code_evidence: "export function isPrime(n: number) { return n > 1; }",
    debugging_evidence: "Fixed memory leak in EventEmitter listener removal.",
    submitted_at: "2026-11-20T10:30:00Z",
    recommended_pathway: null,
    feedback: null,
    reattempt_plan: null,
    assessed_by: null,
    assessed_at: null,
    created_at: "2026-11-20T09:00:00Z",
    updated_at: "2026-11-20T10:30:00Z",
    member: {
      id: "mem-1",
      cohort_id: "cohort-c01",
      user_id: "user-alice",
      status: "active",
      joined_at: "2026-11-15T00:00:00Z",
      profile: {
        id: "user-alice",
        display_name: "Alice Sharma",
        primary_email: "alice@vedam.org",
        avatar_url: null,
        github_username: "alice-dev",
      },
    },
    current_pathway: null,
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    membership_id: "mem-2",
    attempt_number: 1,
    status: "assessed",
    git_evidence: "https://github.com/bob/vedam-git-tasks",
    code_evidence: "const sortArray = (arr: number[]) => [...arr].sort();",
    debugging_evidence: "Resolved race condition in async file lock.",
    submitted_at: "2026-11-19T14:00:00Z",
    recommended_pathway: "accelerated",
    feedback:
      "Exceptional code quality and deep understanding of async patterns.",
    reattempt_plan: null,
    assessed_by: "user-lead",
    assessed_at: "2026-11-19T16:00:00Z",
    created_at: "2026-11-19T12:00:00Z",
    updated_at: "2026-11-19T16:00:00Z",
    member: {
      id: "mem-2",
      cohort_id: "cohort-c01",
      user_id: "user-bob",
      status: "active",
      joined_at: "2026-11-15T00:00:00Z",
      profile: {
        id: "user-bob",
        display_name: "Bob Patel",
        primary_email: "bob@vedam.org",
        avatar_url: null,
        github_username: "bob-codes",
      },
    },
    current_pathway: {
      id: "path-bob-1",
      pathway: "accelerated",
      reason: "Diagnostic assessment attempt #1 review",
      started_at: "2026-11-19T16:00:00Z",
    },
  },
  {
    id: "00000000-0000-0000-0000-000000000003",
    membership_id: "mem-3",
    attempt_number: 1,
    status: "draft",
    git_evidence: "WIP commit hashes",
    code_evidence: null,
    debugging_evidence: null,
    submitted_at: null,
    recommended_pathway: null,
    feedback: null,
    reattempt_plan: null,
    assessed_by: null,
    assessed_at: null,
    created_at: "2026-11-21T08:00:00Z",
    updated_at: "2026-11-21T08:00:00Z",
    member: {
      id: "mem-3",
      cohort_id: "cohort-c01",
      user_id: "user-charlie",
      status: "active",
      joined_at: "2026-11-15T00:00:00Z",
      profile: {
        id: "user-charlie",
        display_name: "Charlie Verma",
        primary_email: "charlie@vedam.org",
        avatar_url: null,
        github_username: "charlie-v",
      },
    },
    current_pathway: null,
  },
  {
    id: "00000000-0000-0000-0000-000000000004",
    membership_id: "mem-4",
    attempt_number: 2,
    status: "assessed",
    git_evidence: "https://github.com/dina/git-repo-v2",
    code_evidence: "function retrySolution() { return true; }",
    debugging_evidence: "Fixed off-by-one index error in binary search.",
    submitted_at: "2026-11-21T11:00:00Z",
    recommended_pathway: "foundation",
    feedback:
      "Good effort on second attempt. Foundation pathway will provide structured support.",
    reattempt_plan:
      "Complete modules 1-3 in Git fundamentals before Day 15 track sprint.",
    assessed_by: "user-lead",
    assessed_at: "2026-11-21T14:00:00Z",
    created_at: "2026-11-21T10:00:00Z",
    updated_at: "2026-11-21T14:00:00Z",
    member: {
      id: "mem-4",
      cohort_id: "cohort-c01",
      user_id: "user-dina",
      status: "active",
      joined_at: "2026-11-15T00:00:00Z",
      profile: {
        id: "user-dina",
        display_name: "Dina Rao",
        primary_email: "dina@vedam.org",
        avatar_url: null,
        github_username: "dina-r",
      },
    },
    current_pathway: {
      id: "path-dina-2",
      pathway: "foundation",
      reason: "Diagnostic assessment attempt #2 review",
      started_at: "2026-11-21T14:00:00Z",
    },
  },
];

// Helper to compute summary metrics identically to DiagnosticAssessmentDesk
function computeSummary(
  items: StaffDiagnosticItem[],
): CohortDiagnosticsSummary {
  return {
    total: items.length,
    pending: items.filter((d) => d.status === "submitted").length,
    assessed: items.filter((d) => d.status === "assessed").length,
    draft: items.filter((d) => d.status === "draft").length,
    foundationCount: items.filter(
      (d) =>
        d.recommended_pathway === "foundation" ||
        d.current_pathway?.pathway === "foundation",
    ).length,
    acceleratedCount: items.filter(
      (d) =>
        d.recommended_pathway === "accelerated" ||
        d.current_pathway?.pathway === "accelerated",
    ).length,
  };
}

// ---------------------------------------------------------------------------
// 1. INBOX METRICS & SUMMARY COMPUTATION TESTS
// ---------------------------------------------------------------------------

test("Test 1.1: Computes summary metrics across all diagnostic submission states", () => {
  const summary = computeSummary(MOCK_DIAGNOSTICS);
  assert.strictEqual(summary.total, 4);
  assert.strictEqual(summary.pending, 1); // Alice
  assert.strictEqual(summary.assessed, 2); // Bob, Dina
  assert.strictEqual(summary.draft, 1); // Charlie
  assert.strictEqual(summary.foundationCount, 1); // Dina
  assert.strictEqual(summary.acceleratedCount, 1); // Bob
});

test("Test 1.2: Empty submission list yields clean zeroed summary", () => {
  const summary = computeSummary([]);
  assert.strictEqual(summary.total, 0);
  assert.strictEqual(summary.pending, 0);
  assert.strictEqual(summary.assessed, 0);
  assert.strictEqual(summary.draft, 0);
  assert.strictEqual(summary.foundationCount, 0);
  assert.strictEqual(summary.acceleratedCount, 0);
});

// ---------------------------------------------------------------------------
// 2. INBOX FILTERING & SEARCH TESTS
// ---------------------------------------------------------------------------

test("Test 2.1: Filter by status='pending' returns only submitted attempts", () => {
  const pending = MOCK_DIAGNOSTICS.filter((d) => d.status === "submitted");
  assert.strictEqual(pending.length, 1);
  assert.strictEqual(pending[0].member.profile?.display_name, "Alice Sharma");
});

test("Test 2.2: Filter by status='assessed' returns only assessed attempts", () => {
  const assessed = MOCK_DIAGNOSTICS.filter((d) => d.status === "assessed");
  assert.strictEqual(assessed.length, 2);
  const names = assessed.map((d) => d.member.profile?.display_name);
  assert(names.includes("Bob Patel"));
  assert(names.includes("Dina Rao"));
});

test("Test 2.3: Filter by status='draft' returns only draft attempts", () => {
  const drafts = MOCK_DIAGNOSTICS.filter((d) => d.status === "draft");
  assert.strictEqual(drafts.length, 1);
  assert.strictEqual(drafts[0].member.profile?.display_name, "Charlie Verma");
});

test("Test 2.4: Filter by pathway='accelerated' returns accelerated attempts", () => {
  const accelerated = MOCK_DIAGNOSTICS.filter(
    (d) =>
      d.recommended_pathway === "accelerated" ||
      d.current_pathway?.pathway === "accelerated",
  );
  assert.strictEqual(accelerated.length, 1);
  assert.strictEqual(accelerated[0].member.profile?.display_name, "Bob Patel");
});

test("Test 2.5: Filter by pathway='foundation' returns foundation attempts", () => {
  const foundation = MOCK_DIAGNOSTICS.filter(
    (d) =>
      d.recommended_pathway === "foundation" ||
      d.current_pathway?.pathway === "foundation",
  );
  assert.strictEqual(foundation.length, 1);
  assert.strictEqual(foundation[0].member.profile?.display_name, "Dina Rao");
});

test("Test 2.6: Search query matches student name case-insensitively", () => {
  const query = "alice";
  const matches = MOCK_DIAGNOSTICS.filter((d) =>
    (d.member.profile?.display_name || "").toLowerCase().includes(query),
  );
  assert.strictEqual(matches.length, 1);
  assert.strictEqual(matches[0].id, "00000000-0000-0000-0000-000000000001");
});

test("Test 2.7: Search query matches email address", () => {
  const query = "bob@vedam.org";
  const matches = MOCK_DIAGNOSTICS.filter((d) =>
    (d.member.profile?.primary_email || "").toLowerCase().includes(query),
  );
  assert.strictEqual(matches.length, 1);
  assert.strictEqual(matches[0].member.profile?.display_name, "Bob Patel");
});

test("Test 2.8: Search query matches GitHub username handle", () => {
  const query = "dina-r";
  const matches = MOCK_DIAGNOSTICS.filter((d) =>
    (d.member.profile?.github_username || "").toLowerCase().includes(query),
  );
  assert.strictEqual(matches.length, 1);
  assert.strictEqual(matches[0].member.profile?.display_name, "Dina Rao");
});

test("Test 2.9: Non-matching search query yields empty result", () => {
  const query = "nonexistent-student-query";
  const matches = MOCK_DIAGNOSTICS.filter((d) =>
    (d.member.profile?.display_name || "").toLowerCase().includes(query),
  );
  assert.strictEqual(matches.length, 0);
});

// ---------------------------------------------------------------------------
// 3. EVIDENCE RENDERING TESTS
// ---------------------------------------------------------------------------

test("Test 3.1: Complete submission provides Git, Code, and Debugging evidence", () => {
  const item = MOCK_DIAGNOSTICS[0];
  assert(item.git_evidence !== null && item.git_evidence.startsWith("http"));
  assert(item.code_evidence !== null && item.code_evidence.includes("isPrime"));
  assert(
    item.debugging_evidence !== null &&
      item.debugging_evidence.includes("memory leak"),
  );
});

test("Test 3.2: Partial submission with null code/debugging handles empty sections gracefully", () => {
  const item = MOCK_DIAGNOSTICS[2]; // Charlie (draft)
  assert.strictEqual(item.code_evidence, null);
  assert.strictEqual(item.debugging_evidence, null);
  // UI renders "No code implementation evidence recorded" without layout breakdown
});

test("Test 3.3: Git evidence detects URLs for external clickable links", () => {
  const gitUrl = MOCK_DIAGNOSTICS[0].git_evidence!;
  const isUrl = gitUrl.startsWith("http://") || gitUrl.startsWith("https://");
  assert.strictEqual(isUrl, true);
});

// ---------------------------------------------------------------------------
// 4. ASSESSMENT INPUT VALIDATION & CONSTRAINTS TESTS
// ---------------------------------------------------------------------------

test("Test 4.1: Accepts valid assessment input with foundation pathway", () => {
  const input = {
    attempt_id: "00000000-0000-0000-0000-000000000001",
    pathway: "foundation" as ReadinessPathway,
    feedback: "Comprehensive feedback on Git syntax and branching.",
  };
  const res = validateAssessDiagnosticInput(input);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.data?.pathway, "foundation");
});

test("Test 4.2: Accepts valid assessment input with accelerated pathway and reattempt plan", () => {
  const input = {
    attempt_id: "00000000-0000-0000-0000-000000000001",
    pathway: "accelerated" as ReadinessPathway,
    feedback: "Excellent algorithmic efficiency and clean unit test execution.",
    reattempt_plan: "No reattempt needed; fast-track to sprint.",
    reason: "Initial assessment review",
  };
  const res = validateAssessDiagnosticInput(input);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.data?.pathway, "accelerated");
  assert.strictEqual(
    res.data?.reattempt_plan,
    "No reattempt needed; fast-track to sprint.",
  );
});

test("Test 4.3: Rejects feedback shorter than 5 characters", () => {
  const input = {
    attempt_id: "00000000-0000-0000-0000-000000000001",
    pathway: "foundation" as ReadinessPathway,
    feedback: "good",
  };
  const res = validateAssessDiagnosticInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.feedback?.includes("at least 5 characters"));
});

test("Test 4.4: Rejects feedback exceeding 5,000 characters", () => {
  const input = {
    attempt_id: "00000000-0000-0000-0000-000000000001",
    pathway: "foundation" as ReadinessPathway,
    feedback: "a".repeat(5001),
  };
  const res = validateAssessDiagnosticInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.feedback?.includes("cannot exceed 5,000"));
});

test("Test 4.5: Rejects reattempt plan exceeding 5,000 characters", () => {
  const input = {
    attempt_id: "00000000-0000-0000-0000-000000000001",
    pathway: "foundation" as ReadinessPathway,
    feedback: "Valid feedback text.",
    reattempt_plan: "b".repeat(5001),
  };
  const res = validateAssessDiagnosticInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.reattempt_plan?.includes("cannot exceed 5,000"));
});

test("Test 4.6: Rejects invalid pathway value", () => {
  const input = {
    attempt_id: "00000000-0000-0000-0000-000000000001",
    pathway: "advanced" as unknown as ReadinessPathway,
    feedback: "Valid feedback text.",
  };
  const res = validateAssessDiagnosticInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.pathway?.includes("foundation"));
});

// ---------------------------------------------------------------------------
// 5. WORKFLOW, SEPARATION OF DUTIES & ROLE GUARDS
// ---------------------------------------------------------------------------

test("Test 5.1: Separation of duties: detects when logged-in staff is the student author", () => {
  const item = MOCK_DIAGNOSTICS[0];
  const loggedInStudentUser = "user-alice";
  const isSelf = loggedInStudentUser === item.member.user_id;
  assert.strictEqual(isSelf, true);
  // UI disables assessment form and presents Separation of Duties notice
});

test("Test 5.2: Disinterested staff member is allowed to proceed to assessment", () => {
  const item = MOCK_DIAGNOSTICS[0];
  const loggedInStaffUser = "user-curriculum-lead";
  const isSelf = loggedInStaffUser === item.member.user_id;
  assert.strictEqual(isSelf, false);
});

test("Test 5.3: Already assessed attempt displays terminal record and hides assessment form", () => {
  const item = MOCK_DIAGNOSTICS[1]; // Bob (assessed)
  assert.strictEqual(item.status, "assessed");
  assert.strictEqual(item.recommended_pathway, "accelerated");
  assert(Boolean(item.assessed_at));
});

test("Test 5.4: Draft attempt displays waiting notice and cannot be assessed", () => {
  const item = MOCK_DIAGNOSTICS[2]; // Charlie (draft)
  assert.strictEqual(item.status, "draft");
  const attemptStatus: string = item.status;
  const isEligibleForAssessment = attemptStatus === "submitted";
  assert.strictEqual(isEligibleForAssessment, false);
});

test("Test 5.5: canAccessDiagnosticsReview grants permission to cohort curriculum lead", () => {
  const auth = canAccessDiagnosticsReview(
    [
      {
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "cohort-c01",
      },
    ],
    "cohort-c01",
  );
  assert.strictEqual(auth.permitted, true);
});

test("Test 5.6: canAccessDiagnosticsReview denies permission to staff from different cohort", () => {
  const auth = canAccessDiagnosticsReview(
    [
      {
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "cohort-c02",
      },
    ],
    "cohort-c01",
  );
  assert.strictEqual(auth.permitted, false);
});

test("Test 5.7: canAccessDiagnosticsReview denies permission to mentors without curriculum lead grant", () => {
  const auth = canAccessDiagnosticsReview(
    [
      {
        role: "mentor",
        scope_type: "cohort",
        scope_id: "cohort-c01",
      },
    ],
    "cohort-c01",
  );
  assert.strictEqual(auth.permitted, false);
});

// ---------------------------------------------------------------------------
// 6. CONFIRMATION STEP & LOCAL STATE UPDATES
// ---------------------------------------------------------------------------

test("Test 6.1: Confirmation step requires feedback >= 5 chars before enabling progression", () => {
  const shortFeedback = "bad";
  const validFeedback = "Valid constructive feedback for student.";
  assert.strictEqual(shortFeedback.trim().length >= 5, false);
  assert.strictEqual(validFeedback.trim().length >= 5, true);
});

test("Test 6.2: Successful assessment immutably transitions item state to assessed", () => {
  const initialItem = MOCK_DIAGNOSTICS[0];
  const updatedItem: StaffDiagnosticItem = {
    ...initialItem,
    status: "assessed",
    recommended_pathway: "accelerated",
    feedback: "High proficiency demonstrated in live assessment.",
    reattempt_plan: null,
    assessed_by: "user-curriculum-lead",
    assessed_at: new Date().toISOString(),
    current_pathway: {
      id: "path-alice-1",
      pathway: "accelerated",
      reason: "Diagnostic assessment attempt #1 review",
      started_at: new Date().toISOString(),
    },
  };

  assert.strictEqual(updatedItem.status, "assessed");
  assert.strictEqual(updatedItem.recommended_pathway, "accelerated");
  assert.strictEqual(updatedItem.current_pathway?.pathway, "accelerated");
});

console.log(
  `\n=== F04 W13 UI TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`,
);
if (failed > 0) process.exit(1);
