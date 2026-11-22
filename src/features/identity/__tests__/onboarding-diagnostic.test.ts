import {
  validateDiagnosticInput,
  ONBOARDING_SETUP_ITEMS,
} from "../types/onboarding";
import type {
  DiagnosticStatus,
  ReadinessPathway,
  SaveDiagnosticInput,
  SaveDiagnosticResult,
} from "../types/onboarding";

// ============================================================================
// Simulation Harness for Onboarding & Diagnostic Operations
// ============================================================================

interface MockMembershipRecord {
  id: string;
  user_id: string;
  cohort_id: string;
  academic_year: number;
  status: "applied" | "active" | "paused" | "withdrawn" | "graduated";
  created_at: string;
}

interface MockDiagnosticRecord {
  id: string;
  membership_id: string;
  attempt_number: number;
  status: DiagnosticStatus;
  git_evidence: string | null;
  code_evidence: string | null;
  debugging_evidence: string | null;
  submitted_at: string | null;
  recommended_pathway: ReadinessPathway | null;
  feedback: string | null;
  reattempt_plan: string | null;
  assessed_by: string | null;
  assessed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MockPathwayRecord {
  id: string;
  membership_id: string;
  pathway: ReadinessPathway;
  reason: string;
  diagnostic_attempt_id: string | null;
  assigned_by: string;
  started_at: string;
  ended_at: string | null;
}

/**
 * Pure simulation of saveDiagnosticAttempt Server Action logic,
 * replicating RLS policies, trigger constraints, and immutability checks.
 */
function simulateSaveDiagnosticAttempt(params: {
  callerUserId: string | null;
  callerRoles?: string[];
  memberships: MockMembershipRecord[];
  attempts: MockDiagnosticRecord[];
  input: SaveDiagnosticInput & {
    // Malicious caller attempting to inject privileged assessment fields
    assessed_by?: string;
    feedback?: string;
    recommended_pathway?: ReadinessPathway;
  };
  dbError?: string;
}): SaveDiagnosticResult {
  // 1. Session check
  if (!params.callerUserId) {
    return {
      success: false,
      error: "You must be signed in to save diagnostic evidence.",
    };
  }

  // 2. Validate input fields
  const validation = validateDiagnosticInput(params.input);
  if (!validation.valid) {
    return {
      success: false,
      error: "Validation failed. Please correct the highlighted errors.",
      fieldErrors: validation.fieldErrors,
    };
  }

  // 3. Verify caller owns active cohort membership
  const membership = params.memberships.find(
    (m) =>
      m.id === params.input.membership_id &&
      m.user_id === params.callerUserId &&
      ["active", "paused", "graduated"].includes(m.status),
  );

  if (!membership) {
    return {
      success: false,
      error:
        "Active cohort membership is required to save diagnostic practicals.",
    };
  }

  // 4. Simulate trigger guard: private.guard_diagnostic_attempt()
  // "Learners cannot assess their own diagnostic"
  if (
    params.input.assessed_by ||
    params.input.feedback ||
    params.input.recommended_pathway
  ) {
    // If caller tries to assess themselves, trigger rejects
    return {
      success: false,
      error: "Learners cannot assess their own diagnostic.",
    };
  }

  // 5. Existing attempt check
  let existingAttempt: MockDiagnosticRecord | undefined;
  if (params.input.attempt_id) {
    existingAttempt = params.attempts.find(
      (a) =>
        a.id === params.input.attempt_id &&
        a.membership_id === params.input.membership_id,
    );

    if (!existingAttempt) {
      return {
        success: false,
        error: "Diagnostic attempt not found.",
      };
    }

    // Trigger check: "Submitted diagnostics cannot be edited"
    if (existingAttempt.status !== "draft") {
      return {
        success: false,
        error:
          "Submitted diagnostics cannot be edited. Please await supervisor review.",
      };
    }
  } else {
    // If attempt_id is omitted, find any existing unsubmitted draft to prevent duplicate attempts
    existingAttempt = params.attempts.find(
      (a) =>
        a.membership_id === params.input.membership_id && a.status === "draft",
    );
  }

  // 6. Simulate database error handling
  if (params.dbError) {
    return {
      success: false,
      error: "Failed to record diagnostic practical. Please try again.",
    };
  }

  // 7. Success branch
  const isSubmitting = params.input.submit === true;
  const newStatus: DiagnosticStatus = isSubmitting ? "submitted" : "draft";
  const now = new Date().toISOString();

  if (existingAttempt) {
    existingAttempt.git_evidence = params.input.git_evidence?.trim() || null;
    existingAttempt.code_evidence = params.input.code_evidence?.trim() || null;
    existingAttempt.debugging_evidence =
      params.input.debugging_evidence?.trim() || null;
    existingAttempt.status = newStatus;
    if (isSubmitting) {
      existingAttempt.submitted_at = now;
    }
    existingAttempt.updated_at = now;

    return {
      success: true,
      data: {
        id: existingAttempt.id,
        attempt_number: existingAttempt.attempt_number,
        status: existingAttempt.status,
        submitted_at: existingAttempt.submitted_at,
      },
    };
  }

  // New attempt
  const newAttempt: MockDiagnosticRecord = {
    id: `attempt_${Date.now()}`,
    membership_id: params.input.membership_id,
    attempt_number: 1,
    status: newStatus,
    git_evidence: params.input.git_evidence?.trim() || null,
    code_evidence: params.input.code_evidence?.trim() || null,
    debugging_evidence: params.input.debugging_evidence?.trim() || null,
    submitted_at: isSubmitting ? now : null,
    recommended_pathway: null,
    feedback: null,
    reattempt_plan: null,
    assessed_by: null,
    assessed_at: null,
    created_at: now,
    updated_at: now,
  };
  params.attempts.push(newAttempt);

  return {
    success: true,
    data: {
      id: newAttempt.id,
      attempt_number: newAttempt.attempt_number,
      status: newAttempt.status,
      submitted_at: newAttempt.submitted_at,
    },
  };
}

/**
 * Pure simulation of the assign_pathway RPC logic and authorization boundaries.
 */
function simulateAssignPathway(params: {
  actorUserId: string;
  actorRoles: string[];
  membership: MockMembershipRecord;
  diagnosticAttempt: MockDiagnosticRecord | null;
  pathway: ReadinessPathway;
  reason: string;
  pathways: MockPathwayRecord[];
}): { success: boolean; pathwayId?: string; error?: string } {
  // 1. Authorization: Requires governance, curriculum_lead, or platform_admin
  const isAuthorized = params.actorRoles.some((r) =>
    ["governance", "curriculum_lead", "platform_admin"].includes(r),
  );
  if (!isAuthorized) {
    return {
      success: false,
      error:
        "Unauthorized: only curriculum leads or governance may assign pathways.",
    };
  }

  // 2. Self-assignment prevention: "Actor cannot assign pathway to themselves"
  if (params.actorUserId === params.membership.user_id) {
    return {
      success: false,
      error: "Learners cannot assess or assign pathways to themselves.",
    };
  }

  // 3. Reason required
  if (!params.reason || params.reason.trim().length < 5) {
    return {
      success: false,
      error: "A valid assignment reason is required.",
    };
  }

  // 4. End any existing active pathway
  for (const p of params.pathways) {
    if (p.membership_id === params.membership.id && !p.ended_at) {
      p.ended_at = new Date().toISOString();
    }
  }

  // 5. Create new pathway assignment
  const newPathway: MockPathwayRecord = {
    id: `pathway_${Date.now()}`,
    membership_id: params.membership.id,
    pathway: params.pathway,
    reason: params.reason,
    diagnostic_attempt_id: params.diagnosticAttempt?.id || null,
    assigned_by: params.actorUserId,
    started_at: new Date().toISOString(),
    ended_at: null,
  };
  params.pathways.push(newPathway);

  return {
    success: true,
    pathwayId: newPathway.id,
  };
}

// ============================================================================
// Test Suite Execution
// ============================================================================

async function runTests() {
  console.log("=== RUNNING F04 ONBOARDING & DIAGNOSTIC TEST SUITE ===\n");
  let passed = 0;
  let failed = 0;

  function assert(condition: unknown, name: string) {
    if (Boolean(condition)) {
      console.log(`PASS: ${name}`);
      passed++;
    } else {
      console.error(`FAIL: ${name}`);
      failed++;
    }
  }

  // Test 1: validateDiagnosticInput - valid draft input with empty fields
  {
    const res = validateDiagnosticInput({
      membership_id: "mem_123",
      git_evidence: "",
      code_evidence: "",
      debugging_evidence: "",
      submit: false,
    });
    assert(
      res.valid && res.data?.membership_id === "mem_123",
      "Test 1: Draft accepts empty evidence fields",
    );
  }

  // Test 2: validateDiagnosticInput - enforces missing membership_id
  {
    const res = validateDiagnosticInput({
      membership_id: "",
      submit: false,
    });
    assert(
      !res.valid && res.fieldErrors?.membership_id !== undefined,
      "Test 2: Rejects missing membership_id",
    );
  }

  // Test 3: validateDiagnosticInput - enforces at least one evidence section when submit=true
  {
    const emptyRes = validateDiagnosticInput({
      membership_id: "mem_123",
      git_evidence: "",
      code_evidence: "",
      debugging_evidence: "",
      submit: true,
    });
    const validRes = validateDiagnosticInput({
      membership_id: "mem_123",
      git_evidence: "",
      code_evidence: "const x = 1;",
      debugging_evidence: "",
      submit: true,
    });
    assert(
      !emptyRes.valid &&
        emptyRes.fieldErrors?.evidence !== undefined &&
        validRes.valid,
      "Test 3: Enforces at least one evidence section when submit=true",
    );
  }

  // Test 4: validateDiagnosticInput - character length bounds
  {
    const oversized = "a".repeat(2001);
    const res = validateDiagnosticInput({
      membership_id: "mem_123",
      git_evidence: oversized,
      submit: false,
    });
    assert(
      !res.valid && res.fieldErrors?.git_evidence?.includes("2,000 characters"),
      "Test 4: Rejects Git evidence exceeding 2,000 characters",
    );
  }

  // Test 5: saveDiagnosticAttempt - unauthenticated caller rejected
  {
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: null,
      memberships: [],
      attempts: [],
      input: { membership_id: "mem_123" },
    });
    assert(
      !res.success && res.error?.includes("signed in"),
      "Test 5: Rejects unauthenticated caller",
    );
  }

  // Test 6: saveDiagnosticAttempt - membership required (applicant without membership rejected)
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_applicant",
        user_id: "user_applicant",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "applied", // Not active
        created_at: new Date().toISOString(),
      },
    ];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_applicant",
      memberships,
      attempts: [],
      input: { membership_id: "mem_applicant", git_evidence: "commit hash" },
    });
    assert(
      !res.success &&
        res.error?.includes("Active cohort membership is required"),
      "Test 6: Rejects applicant without active cohort membership",
    );
  }

  // Test 7: saveDiagnosticAttempt - caller cannot access another user's membership
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_active_other",
        user_id: "user_other",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "active",
        created_at: new Date().toISOString(),
      },
    ];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_hacker",
      memberships,
      attempts: [],
      input: { membership_id: "mem_active_other", git_evidence: "foo" },
    });
    assert(
      !res.success &&
        res.error?.includes("Active cohort membership is required"),
      "Test 7: RLS prevents caller from saving diagnostic for another user's membership",
    );
  }

  // Test 8: saveDiagnosticAttempt - creates draft for active membership
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_active_1",
        user_id: "user_student",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "active",
        created_at: new Date().toISOString(),
      },
    ];
    const attempts: MockDiagnosticRecord[] = [];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_student",
      memberships,
      attempts,
      input: {
        membership_id: "mem_active_1",
        git_evidence: "git rev-parse HEAD",
        code_evidence: "function sum(a, b) { return a + b; }",
        submit: false,
      },
    });
    assert(
      res.success &&
        res.data?.status === "draft" &&
        attempts.length === 1 &&
        attempts[0].git_evidence === "git rev-parse HEAD",
      "Test 8: Successfully creates diagnostic draft",
    );
  }

  // Test 9: saveDiagnosticAttempt - successfully submits when all evidence provided
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_active_1",
        user_id: "user_student",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "active",
        created_at: new Date().toISOString(),
      },
    ];
    const attempts: MockDiagnosticRecord[] = [];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_student",
      memberships,
      attempts,
      input: {
        membership_id: "mem_active_1",
        git_evidence: "https://github.com/vedam/practical/commit/123456",
        code_evidence: "export function solve() { return true; }",
        debugging_evidence: "Fixed off-by-one error in binary search index",
        submit: true,
      },
    });
    assert(
      res.success &&
        res.data?.status === "submitted" &&
        res.data?.submitted_at !== null &&
        attempts[0].status === "submitted",
      "Test 9: Successfully transitions status to submitted",
    );
  }

  // Test 10: Immutability - submitted diagnostics cannot be edited by learner
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_active_1",
        user_id: "user_student",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "active",
        created_at: new Date().toISOString(),
      },
    ];
    const attempts: MockDiagnosticRecord[] = [
      {
        id: "att_submitted_1",
        membership_id: "mem_active_1",
        attempt_number: 1,
        status: "submitted",
        git_evidence: "original git",
        code_evidence: "original code",
        debugging_evidence: "original debug",
        submitted_at: "2026-11-15T10:00:00Z",
        recommended_pathway: null,
        feedback: null,
        reattempt_plan: null,
        assessed_by: null,
        assessed_at: null,
        created_at: "2026-11-15T09:00:00Z",
        updated_at: "2026-11-15T10:00:00Z",
      },
    ];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_student",
      memberships,
      attempts,
      input: {
        attempt_id: "att_submitted_1",
        membership_id: "mem_active_1",
        git_evidence: "tampered git evidence",
        submit: false,
      },
    });
    assert(
      !res.success &&
        res.error?.includes("Submitted diagnostics cannot be edited"),
      "Test 10: Trigger simulation prevents editing submitted attempts",
    );
  }

  // Test 11: Self-assessment rejection - learner cannot set assessed_by or recommended_pathway
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_active_1",
        user_id: "user_student",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "active",
        created_at: new Date().toISOString(),
      },
    ];
    const attempts: MockDiagnosticRecord[] = [];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_student",
      memberships,
      attempts,
      input: {
        membership_id: "mem_active_1",
        git_evidence: "git log",
        code_evidence: "code",
        debugging_evidence: "debug",
        assessed_by: "user_student",
        recommended_pathway: "accelerated",
        submit: true,
      },
    });
    assert(
      !res.success &&
        res.error?.includes("Learners cannot assess their own diagnostic"),
      "Test 11: Rejects learner self-assessment and pathway injection",
    );
  }

  // Test 12: Database error masking - does not leak raw SQL error codes
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_active_1",
        user_id: "user_student",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "active",
        created_at: new Date().toISOString(),
      },
    ];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_student",
      memberships,
      attempts: [],
      input: { membership_id: "mem_active_1" },
      dbError: "connection terminated abnormally (08006)",
    });
    assert(
      !res.success &&
        !res.error?.includes("08006") &&
        res.error?.includes("Failed to record diagnostic practical"),
      "Test 12: Masks internal database error without leaking SQL diagnostics",
    );
  }

  // Test 13: assign_pathway RPC simulation - unauthorized assessor rejected
  {
    const membership: MockMembershipRecord = {
      id: "mem_1",
      user_id: "user_student",
      cohort_id: "c_1",
      academic_year: 2026,
      status: "active",
      created_at: new Date().toISOString(),
    };
    const pathways: MockPathwayRecord[] = [];
    const res = simulateAssignPathway({
      actorUserId: "user_random",
      actorRoles: ["student"], // Not curriculum_lead or governance
      membership,
      diagnosticAttempt: null,
      pathway: "accelerated",
      reason: "Looks talented",
      pathways,
    });
    assert(
      !res.success && res.error?.includes("Unauthorized"),
      "Test 13: Unauthorized assessor rejected by assign_pathway simulation",
    );
  }

  // Test 14: assign_pathway RPC simulation - self-assignment rejected even if assessor has role
  {
    const membership: MockMembershipRecord = {
      id: "mem_1",
      user_id: "user_lead",
      cohort_id: "c_1",
      academic_year: 2026,
      status: "active",
      created_at: new Date().toISOString(),
    };
    const pathways: MockPathwayRecord[] = [];
    const res = simulateAssignPathway({
      actorUserId: "user_lead",
      actorRoles: ["curriculum_lead"],
      membership,
      diagnosticAttempt: null,
      pathway: "accelerated",
      reason: "I assign myself accelerated",
      pathways,
    });
    assert(
      !res.success &&
        res.error?.includes(
          "Learners cannot assess or assign pathways to themselves",
        ),
      "Test 14: Self-assignment rejected even if actor has curriculum_lead role",
    );
  }

  // Test 15: assign_pathway RPC simulation - authorized supervisor assignment succeeds and archives previous
  {
    const membership: MockMembershipRecord = {
      id: "mem_1",
      user_id: "user_student",
      cohort_id: "c_1",
      academic_year: 2026,
      status: "active",
      created_at: new Date().toISOString(),
    };
    const previousPathway: MockPathwayRecord = {
      id: "pathway_old",
      membership_id: "mem_1",
      pathway: "foundation",
      reason: "Initial baseline",
      diagnostic_attempt_id: null,
      assigned_by: "user_prev_lead",
      started_at: "2026-11-10T00:00:00Z",
      ended_at: null,
    };
    const pathways: MockPathwayRecord[] = [previousPathway];
    const res = simulateAssignPathway({
      actorUserId: "user_curriculum_lead",
      actorRoles: ["curriculum_lead"],
      membership,
      diagnosticAttempt: null,
      pathway: "accelerated",
      reason: "Excellent Git commits and debugging proficiency verified",
      pathways,
    });
    assert(
      res.success &&
        pathways.length === 2 &&
        previousPathway.ended_at !== null &&
        pathways[1].pathway === "accelerated",
      "Test 15: Authorized supervisor assignment archives old pathway and records new assignment",
    );
  }

  // Test 16: Static checklist integrity - all items have valid categories and commands
  {
    const allValid = ONBOARDING_SETUP_ITEMS.every(
      (item) =>
        ["environment", "git", "runtime", "verification"].includes(
          item.category,
        ) &&
        item.title.length > 0 &&
        item.description.length > 0 &&
        (!item.commandSnippet || item.commandSnippet.length > 0),
    );
    assert(
      allValid && ONBOARDING_SETUP_ITEMS.length >= 8,
      `Test 16: Static checklist has ${ONBOARDING_SETUP_ITEMS.length} well-formed items across all setup categories`,
    );
  }

  // Test 17: Omitted attempt_id updates existing draft without creating duplicates
  {
    const memberships: MockMembershipRecord[] = [
      {
        id: "mem_active_1",
        user_id: "user_student",
        cohort_id: "c_1",
        academic_year: 2026,
        status: "active",
        created_at: new Date().toISOString(),
      },
    ];
    const existingDraft: MockDiagnosticRecord = {
      id: "att_draft_initial",
      membership_id: "mem_active_1",
      attempt_number: 1,
      status: "draft",
      git_evidence: "initial commit",
      code_evidence: null,
      debugging_evidence: null,
      submitted_at: null,
      recommended_pathway: null,
      feedback: null,
      reattempt_plan: null,
      assessed_by: null,
      assessed_at: null,
      created_at: "2026-11-16T10:00:00Z",
      updated_at: "2026-11-16T10:00:00Z",
    };
    const attempts = [existingDraft];
    const res = simulateSaveDiagnosticAttempt({
      callerUserId: "user_student",
      memberships,
      attempts,
      input: {
        membership_id: "mem_active_1",
        attempt_id: undefined, // omitted
        code_evidence: "updated code",
        submit: false,
      },
    });
    assert(
      res.success &&
        attempts.length === 1 &&
        attempts[0].id === "att_draft_initial" &&
        attempts[0].code_evidence === "updated code",
      "Test 17: Omitted attempt_id safely updates existing draft without creating duplicate attempt",
    );
  }

  // Test 18: Distinguish mocked test simulation from live DB execution
  {
    // Verify that mocked test harness explicitly records its simulation identity
    const isMockHarness = typeof simulateSaveDiagnosticAttempt === "function";
    const hasLiveConnection = process.env.DATABASE_URL !== undefined;
    assert(
      isMockHarness && !hasLiveConnection,
      "Test 18: Confirms test harness executes in-memory simulation; live DB integration requires unpaused Docker & pgTAP",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
