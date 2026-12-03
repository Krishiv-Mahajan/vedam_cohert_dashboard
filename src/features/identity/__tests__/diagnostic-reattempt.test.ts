import test from "node:test";
import assert from "node:assert/strict";
import {
  validateStartReattemptInput,
  validateDiagnosticInput,
  type DiagnosticAttempt,
} from "../types/onboarding";

// ---------------------------------------------------------------------------
// 1. Validator Tests
// ---------------------------------------------------------------------------

test("Test 1.1: validateStartReattemptInput accepts valid membership UUID", () => {
  const result = validateStartReattemptInput({
    membership_id: "23000000-0000-0000-0000-000000000001",
  });
  assert.equal(result.valid, true);
  assert.equal(
    result.data?.membership_id,
    "23000000-0000-0000-0000-000000000001",
  );
  assert.equal(result.fieldErrors, undefined);
});

test("Test 1.2: validateStartReattemptInput rejects missing membership ID", () => {
  const result = validateStartReattemptInput({});
  assert.equal(result.valid, false);
  assert.ok(result.fieldErrors?.membership_id);
});

test("Test 1.3: validateStartReattemptInput rejects invalid UUID", () => {
  const result = validateStartReattemptInput({
    membership_id: "not-a-valid-uuid",
  });
  assert.equal(result.valid, false);
  assert.ok(result.fieldErrors?.membership_id);
});

test("Test 1.4: validateStartReattemptInput rejects non-object input", () => {
  assert.equal(validateStartReattemptInput(null).valid, false);
  assert.equal(validateStartReattemptInput("string").valid, false);
  assert.equal(validateStartReattemptInput(123).valid, false);
});

// ---------------------------------------------------------------------------
// 2. Reattempt Eligibility & State Logic
// ---------------------------------------------------------------------------

interface MockDiagnosticState {
  attempts: DiagnosticAttempt[];
  membershipId: string;
}

function evaluateReattemptEligibility(state: MockDiagnosticState): {
  canStartReattempt: boolean;
  activeAttempt: DiagnosticAttempt | null;
  reason?: string;
  nextAttemptNumber: number;
} {
  const sorted = [...state.attempts].sort(
    (a, b) => b.attempt_number - a.attempt_number,
  );
  const latest = sorted[0] || null;

  if (!latest) {
    return {
      canStartReattempt: false,
      activeAttempt: null,
      reason: "No initial attempt found. Start with initial practical.",
      nextAttemptNumber: 1,
    };
  }

  if (latest.status === "draft") {
    return {
      canStartReattempt: false,
      activeAttempt: latest,
      reason: "Active draft already in progress.",
      nextAttemptNumber: latest.attempt_number,
    };
  }

  if (latest.status === "submitted") {
    return {
      canStartReattempt: false,
      activeAttempt: latest,
      reason: "Previous attempt is under review. Await assessment.",
      nextAttemptNumber: latest.attempt_number + 1,
    };
  }

  if (latest.status === "assessed") {
    return {
      canStartReattempt: true,
      activeAttempt: latest,
      nextAttemptNumber: latest.attempt_number + 1,
    };
  }

  return {
    canStartReattempt: false,
    activeAttempt: latest,
    nextAttemptNumber: latest.attempt_number + 1,
  };
}

test("Test 2.1: Student with assessed Attempt #1 is eligible to start reattempt", () => {
  const state: MockDiagnosticState = {
    membershipId: "23000000-0000-0000-0000-000000000001",
    attempts: [
      {
        id: "d-1",
        membership_id: "23000000-0000-0000-0000-000000000001",
        attempt_number: 1,
        status: "assessed",
        git_evidence: "https://github.com/alice/pr/1",
        code_evidence: "const x = 1;",
        debugging_evidence: "fixed error",
        submitted_at: "2026-11-20T10:00:00Z",
        recommended_pathway: "foundation",
        feedback: "Focus on testing.",
        reattempt_plan: "Complete unit tests.",
        assessed_by: "staff-1",
        assessed_at: "2026-11-21T10:00:00Z",
        created_at: "2026-11-19T10:00:00Z",
        updated_at: "2026-11-21T10:00:00Z",
      },
    ],
  };

  const eligibility = evaluateReattemptEligibility(state);
  assert.equal(eligibility.canStartReattempt, true);
  assert.equal(eligibility.nextAttemptNumber, 2);
  assert.equal(eligibility.activeAttempt?.status, "assessed");
});

test("Test 2.2: Student with submitted attempt awaiting review cannot start reattempt", () => {
  const state: MockDiagnosticState = {
    membershipId: "23000000-0000-0000-0000-000000000001",
    attempts: [
      {
        id: "d-1",
        membership_id: "23000000-0000-0000-0000-000000000001",
        attempt_number: 1,
        status: "submitted",
        git_evidence: "https://github.com/alice/pr/1",
        code_evidence: "const x = 1;",
        debugging_evidence: "fixed error",
        submitted_at: "2026-11-20T10:00:00Z",
        recommended_pathway: null,
        feedback: null,
        reattempt_plan: null,
        assessed_by: null,
        assessed_at: null,
        created_at: "2026-11-19T10:00:00Z",
        updated_at: "2026-11-20T10:00:00Z",
      },
    ],
  };

  const eligibility = evaluateReattemptEligibility(state);
  assert.equal(eligibility.canStartReattempt, false);
  assert.match(eligibility.reason || "", /under review/i);
});

test("Test 2.3: Student with active draft cannot start another reattempt", () => {
  const state: MockDiagnosticState = {
    membershipId: "23000000-0000-0000-0000-000000000001",
    attempts: [
      {
        id: "d-1",
        membership_id: "23000000-0000-0000-0000-000000000001",
        attempt_number: 1,
        status: "assessed",
        git_evidence: "...",
        code_evidence: "...",
        debugging_evidence: "...",
        submitted_at: "2026-11-20T10:00:00Z",
        recommended_pathway: "foundation",
        feedback: "Needs improvement",
        reattempt_plan: "Redo git workflow",
        assessed_by: "staff-1",
        assessed_at: "2026-11-21T10:00:00Z",
        created_at: "2026-11-19T10:00:00Z",
        updated_at: "2026-11-21T10:00:00Z",
      },
      {
        id: "d-2",
        membership_id: "23000000-0000-0000-0000-000000000001",
        attempt_number: 2,
        status: "draft",
        git_evidence: "new git link",
        code_evidence: null,
        debugging_evidence: null,
        submitted_at: null,
        recommended_pathway: null,
        feedback: null,
        reattempt_plan: null,
        assessed_by: null,
        assessed_at: null,
        created_at: "2026-11-22T10:00:00Z",
        updated_at: "2026-11-22T10:00:00Z",
      },
    ],
  };

  const eligibility = evaluateReattemptEligibility(state);
  assert.equal(eligibility.canStartReattempt, false);
  assert.match(eligibility.reason || "", /already in progress/i);
  assert.equal(eligibility.activeAttempt?.id, "d-2");
});

test("Test 2.4: Attempt number increments monotonically upon reattempt", () => {
  const state: MockDiagnosticState = {
    membershipId: "23000000-0000-0000-0000-000000000001",
    attempts: [
      {
        id: "d-1",
        membership_id: "23000000-0000-0000-0000-000000000001",
        attempt_number: 1,
        status: "assessed",
        git_evidence: null,
        code_evidence: null,
        debugging_evidence: null,
        submitted_at: "2026-11-20T10:00:00Z",
        recommended_pathway: "foundation",
        feedback: "First attempt",
        reattempt_plan: "Try again",
        assessed_by: "staff-1",
        assessed_at: "2026-11-21T10:00:00Z",
        created_at: "2026-11-19T10:00:00Z",
        updated_at: "2026-11-21T10:00:00Z",
      },
      {
        id: "d-2",
        membership_id: "23000000-0000-0000-0000-000000000001",
        attempt_number: 2,
        status: "assessed",
        git_evidence: null,
        code_evidence: null,
        debugging_evidence: null,
        submitted_at: "2026-11-22T10:00:00Z",
        recommended_pathway: "foundation",
        feedback: "Second attempt",
        reattempt_plan: "Final attempt",
        assessed_by: "staff-1",
        assessed_at: "2026-11-23T10:00:00Z",
        created_at: "2026-11-21T10:00:00Z",
        updated_at: "2026-11-23T10:00:00Z",
      },
    ],
  };

  const eligibility = evaluateReattemptEligibility(state);
  assert.equal(eligibility.canStartReattempt, true);
  assert.equal(eligibility.nextAttemptNumber, 3);
});

// ---------------------------------------------------------------------------
// 3. Immutability & Historical Separation
// ---------------------------------------------------------------------------

test("Test 3.1: Separates active draft from historical assessed attempts", () => {
  const attempts: DiagnosticAttempt[] = [
    {
      id: "d-2",
      membership_id: "m-1",
      attempt_number: 2,
      status: "draft",
      git_evidence: "https://github.com/alice/attempt2",
      code_evidence: null,
      debugging_evidence: null,
      submitted_at: null,
      recommended_pathway: null,
      feedback: null,
      reattempt_plan: null,
      assessed_by: null,
      assessed_at: null,
      created_at: "2026-11-22T10:00:00Z",
      updated_at: "2026-11-22T10:00:00Z",
    },
    {
      id: "d-1",
      membership_id: "m-1",
      attempt_number: 1,
      status: "assessed",
      git_evidence: "https://github.com/alice/attempt1",
      code_evidence: "const old = true;",
      debugging_evidence: "old debug notes",
      submitted_at: "2026-11-20T10:00:00Z",
      recommended_pathway: "foundation",
      feedback: "Needs more unit tests.",
      reattempt_plan: "Write Jest tests for the calculator.",
      assessed_by: "staff-uuid",
      assessed_at: "2026-11-21T10:00:00Z",
      created_at: "2026-11-19T10:00:00Z",
      updated_at: "2026-11-21T10:00:00Z",
    },
  ];

  const currentAttempt = attempts[0];
  const historyAttempts = attempts.filter((a) => a.id !== currentAttempt.id);

  assert.equal(currentAttempt.attempt_number, 2);
  assert.equal(currentAttempt.status, "draft");
  assert.equal(historyAttempts.length, 1);
  assert.equal(historyAttempts[0].attempt_number, 1);
  assert.equal(historyAttempts[0].status, "assessed");
  assert.equal(historyAttempts[0].feedback, "Needs more unit tests.");
  assert.equal(
    historyAttempts[0].reattempt_plan,
    "Write Jest tests for the calculator.",
  );
});

test("Test 3.2: Finds prior assessed attempt to populate reference guidance banner", () => {
  const attempts: DiagnosticAttempt[] = [
    {
      id: "d-2",
      membership_id: "m-1",
      attempt_number: 2,
      status: "draft",
      git_evidence: null,
      code_evidence: null,
      debugging_evidence: null,
      submitted_at: null,
      recommended_pathway: null,
      feedback: null,
      reattempt_plan: null,
      assessed_by: null,
      assessed_at: null,
      created_at: "2026-11-22T10:00:00Z",
      updated_at: "2026-11-22T10:00:00Z",
    },
    {
      id: "d-1",
      membership_id: "m-1",
      attempt_number: 1,
      status: "assessed",
      git_evidence: "https://github.com/alice/attempt1",
      code_evidence: null,
      debugging_evidence: null,
      submitted_at: "2026-11-20T10:00:00Z",
      recommended_pathway: "foundation",
      feedback: "Initial feedback",
      reattempt_plan: "Do exercises 1-5",
      assessed_by: "staff-1",
      assessed_at: "2026-11-21T10:00:00Z",
      created_at: "2026-11-19T10:00:00Z",
      updated_at: "2026-11-21T10:00:00Z",
    },
  ];

  const currentAttemptId = "d-2";
  const previousAssessed = attempts.find(
    (a) => a.status === "assessed" && a.id !== currentAttemptId,
  );

  assert.ok(previousAssessed);
  assert.equal(previousAssessed.attempt_number, 1);
  assert.equal(previousAssessed.reattempt_plan, "Do exercises 1-5");
});

// ---------------------------------------------------------------------------
// 4. Evidence Validation & Draft Saving for Reattempts
// ---------------------------------------------------------------------------

test("Test 4.1: validateDiagnosticInput validates reattempt draft save without submitting", () => {
  const input = {
    membership_id: "23000000-0000-0000-0000-000000000001",
    attempt_id: "d-2",
    git_evidence: "https://github.com/student/reattempt-branch",
    submit: false,
  };

  const res = validateDiagnosticInput(input);
  assert.equal(res.valid, true);
  assert.equal(res.data?.submit, false);
  assert.equal(
    res.data?.git_evidence,
    "https://github.com/student/reattempt-branch",
  );
});

test("Test 4.2: validateDiagnosticInput rejects submission with zero evidence on reattempt", () => {
  const input = {
    membership_id: "23000000-0000-0000-0000-000000000001",
    attempt_id: "d-2",
    git_evidence: "",
    code_evidence: "",
    debugging_evidence: "",
    submit: true,
  };

  const res = validateDiagnosticInput(input);
  assert.equal(res.valid, false);
  assert.ok(res.fieldErrors?.evidence);
});

test("Test 4.3: validateDiagnosticInput enforces character bounds on reattempt evidence", () => {
  const input = {
    membership_id: "23000000-0000-0000-0000-000000000001",
    git_evidence: "a".repeat(2001),
    code_evidence: "b".repeat(5001),
    debugging_evidence: "c".repeat(5001),
  };

  const res = validateDiagnosticInput(input);
  assert.equal(res.valid, false);
  assert.ok(res.fieldErrors?.git_evidence?.includes("2,000"));
  assert.ok(res.fieldErrors?.code_evidence?.includes("5,000"));
  assert.ok(res.fieldErrors?.debugging_evidence?.includes("5,000"));
});

// ---------------------------------------------------------------------------
// 5. Incomplete Practical Identification & Supported Reattempt (F04 Policy)
// ---------------------------------------------------------------------------

function checkEvidenceCompleteness(attempt: Partial<DiagnosticAttempt>): {
  isIncomplete: boolean;
  missingCategories: string[];
} {
  const missingCategories: string[] = [];
  if (!attempt.git_evidence?.trim())
    missingCategories.push("Git & Workflow Evidence");
  if (!attempt.code_evidence?.trim())
    missingCategories.push("Code Implementation Evidence");
  if (!attempt.debugging_evidence?.trim())
    missingCategories.push("Debugging Analysis");
  return {
    isIncomplete: missingCategories.length > 0,
    missingCategories,
  };
}

test("Test 5.1: Identifies incomplete practical when code and debugging evidence are missing", () => {
  const attempt: Partial<DiagnosticAttempt> = {
    git_evidence: "https://github.com/student/pr-1",
    code_evidence: null,
    debugging_evidence: "",
  };

  const result = checkEvidenceCompleteness(attempt);
  assert.equal(result.isIncomplete, true);
  assert.equal(result.missingCategories.length, 2);
  assert.deepEqual(result.missingCategories, [
    "Code Implementation Evidence",
    "Debugging Analysis",
  ]);
});

test("Test 5.2: Identifies complete practical when all three evidence components are present", () => {
  const attempt: Partial<DiagnosticAttempt> = {
    git_evidence: "https://github.com/student/pr-1",
    code_evidence: "const solve = () => 42;",
    debugging_evidence: "Identified off-by-one error in loop condition.",
  };

  const result = checkEvidenceCompleteness(attempt);
  assert.equal(result.isIncomplete, false);
  assert.equal(result.missingCategories.length, 0);
});
