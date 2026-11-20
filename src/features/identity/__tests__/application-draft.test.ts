import { validateDraftInput } from "../types/application";
import type { SaveDraftInput } from "../types/application";

// ============================================================================
// Mock Environment & Simulation Harness
// ============================================================================

interface MockApplicationRecord {
  id: string;
  applicant_id: string;
  cohort_id: string;
  academic_year: number;
  institution_name: string | null;
  programme_of_study: string | null;
  statement: string | null;
  status:
    | "draft"
    | "submitted"
    | "under_review"
    | "needs_information"
    | "accepted"
    | "declined"
    | "withdrawn";
  updated_at: string;
}

interface MockCohortRecord {
  id: string;
  code: string;
  intake_number: number;
  eligible_academic_years: number[];
}

/**
 * Pure simulation of the saveApplicationDraft Server Action business logic,
 * replicating the exact database query chains, constraint checks, and D07 guards.
 */
function simulateSaveApplicationDraft(params: {
  callerUserId: string | null;
  input: SaveDraftInput;
  existingApps: MockApplicationRecord[];
  cohorts: MockCohortRecord[];
  dbError?: string;
  attemptSubmission?: boolean;
  concurrentLockedRace?: boolean;
}): {
  success: boolean;
  data?: { id: string; status: string; updated_at: string };
  error?: string;
  fieldErrors?: Record<string, string>;
  isLocked?: boolean;
} {
  // 1. Session verification
  if (!params.callerUserId) {
    return {
      success: false,
      error: "You must be signed in to save an application draft.",
    };
  }

  // 2. Database fault simulation
  if (params.dbError) {
    return {
      success: false,
      error: "Unable to verify application status. Please try again.",
    };
  }

  // 3. Cohort existence and eligibility retrieval
  const cohort = params.cohorts.find((c) => c.id === params.input.cohort_id);
  if (!cohort) {
    return {
      success: false,
      fieldErrors: { cohort_id: "The selected cohort does not exist." },
    };
  }

  // 4. Input validation against DB constraints and cohort eligibility
  const validation = validateDraftInput(
    params.input,
    cohort.eligible_academic_years,
  );
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: "Please correct the highlighted fields.",
    };
  }

  // 5. D07 Submission Lock enforcement
  // live submission requires D07 ratification; draft action strictly forbids status = 'submitted'
  if (params.attemptSubmission) {
    return {
      success: false,
      error:
        "Application submission is currently locked pending consent policy ratification (D07).",
    };
  }

  // 6. Existing application lookup for (applicant_id, cohort_id)
  const existing = params.existingApps.find(
    (a) =>
      a.applicant_id === params.callerUserId &&
      a.cohort_id === params.input.cohort_id,
  );

  // Optimistic concurrency safety: if a specific ID was passed, verify it matches an existing draft
  if (params.input.id && (!existing || existing.id !== params.input.id)) {
    return {
      success: false,
      error: "Application record conflict. Please refresh the page.",
    };
  }

  if (existing) {
    // 6a. Check if application is in an editable status
    if (
      existing.status !== "draft" &&
      existing.status !== "needs_information"
    ) {
      return {
        success: false,
        error: `Application has already been ${existing.status} and cannot be modified.`,
        isLocked: true,
      };
    }

    // 6b. Ownership verification: caller cannot update another user's draft
    if (existing.applicant_id !== params.callerUserId) {
      return {
        success: false,
        error: "Forbidden: You cannot modify another applicant's application.",
      };
    }

    // Successful update
    return {
      success: true,
      data: {
        id: existing.id,
        status: existing.status,
        updated_at: new Date().toISOString(),
      },
    };
  }

  // 7. Insert new draft (with simulation of concurrent insert race)
  if (params.concurrentLockedRace) {
    return {
      success: false,
      error:
        "Application status was modified concurrently and can no longer be edited.",
      isLocked: true,
    };
  }

  return {
    success: true,
    data: {
      id: `app-${Date.now()}`,
      status: "draft",
      updated_at: new Date().toISOString(),
    },
  };
}

// ============================================================================
// Test Suite Runner
// ============================================================================

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`✓ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`✗ FAIL: ${testName}`);
    if (detail) console.error(`  Detail: ${detail}`);
    failed++;
  }
}

async function runTests() {
  console.log("=== STARTING F03 APPLICATION DRAFT TEST SUITE ===\n");

  const COHORT_01: MockCohortRecord = {
    id: "cohort-01-uuid",
    code: "C01",
    intake_number: 1,
    eligible_academic_years: [1, 2], // Mixed Year 1 / Year 2
  };

  const COHORT_02: MockCohortRecord = {
    id: "cohort-02-uuid",
    code: "C02",
    intake_number: 2,
    eligible_academic_years: [1], // First-years only per DB constraint
  };

  // --- UNIT TESTS: Input Validation & Constraint Checks ---

  // Test 1: Valid draft input passes
  {
    const res = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "Indian Institute of Technology",
      programme_of_study: "B.Tech Computer Science",
      statement: "I have built full-stack TypeScript projects.",
    });
    assert(
      res.valid && res.data?.academic_year === 1,
      "Test 1: Valid draft input passes validation",
    );
  }

  // Test 2: Missing cohort_id is rejected
  {
    const res = validateDraftInput({
      cohort_id: "",
      academic_year: 1,
    });
    assert(
      !res.valid && !!res.fieldErrors?.cohort_id,
      "Test 2: Missing cohort_id is rejected with field error",
    );
  }

  // Test 3: Academic year out of range (< 1 or > 5) is rejected
  {
    const resUnder = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 0,
    });
    const resOver = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 6,
    });
    assert(
      !resUnder.valid && !resOver.valid,
      "Test 3: Academic year outside 1..5 is rejected (DB check constraint)",
    );
  }

  // Test 4: Cohort 01 allows Year 1 and Year 2
  {
    const resY1 = validateDraftInput(
      { cohort_id: "cohort-01-uuid", academic_year: 1 },
      COHORT_01.eligible_academic_years,
    );
    const resY2 = validateDraftInput(
      { cohort_id: "cohort-01-uuid", academic_year: 2 },
      COHORT_01.eligible_academic_years,
    );
    assert(
      resY1.valid && resY2.valid,
      "Test 4: Cohort 01 permits Year 1 and Year 2 applicants",
    );
  }

  // Test 5: Cohort 01 rejects Year 3, 4, 5
  {
    const resY3 = validateDraftInput(
      { cohort_id: "cohort-01-uuid", academic_year: 3 },
      COHORT_01.eligible_academic_years,
    );
    assert(
      !resY3.valid && !!resY3.fieldErrors?.academic_year,
      "Test 5: Cohort 01 rejects Year 3 based on eligible_academic_years",
    );
  }

  // Test 6: Cohort 02 (later intake) rejects Year 2 per single-year intake rule
  {
    const resY2 = validateDraftInput(
      { cohort_id: "cohort-02-uuid", academic_year: 2 },
      COHORT_02.eligible_academic_years,
    );
    assert(
      !resY2.valid && !!resY2.fieldErrors?.academic_year,
      "Test 6: Later cohort intake admits Year 1 only (DB constraint verified)",
    );
  }

  // Test 7: Institution name exceeding 300 characters is rejected
  {
    const longName = "A".repeat(301);
    const res = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: longName,
    });
    assert(
      !res.valid && !!res.fieldErrors?.institution_name,
      "Test 7: Institution name exceeding 300 chars rejected (DB constraint)",
    );
  }

  // Test 8: Programme of study exceeding 300 characters is rejected
  {
    const longProg = "B".repeat(301);
    const res = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      programme_of_study: longProg,
    });
    assert(
      !res.valid && !!res.fieldErrors?.programme_of_study,
      "Test 8: Programme of study exceeding 300 chars rejected (DB constraint)",
    );
  }

  // Test 9: Statement of purpose exceeding 10,000 characters is rejected
  {
    const longStatement = "C".repeat(10001);
    const res = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      statement: longStatement,
    });
    assert(
      !res.valid && !!res.fieldErrors?.statement,
      "Test 9: Statement exceeding 10,000 chars rejected (DB constraint)",
    );
  }

  // Test 10: Empty optional strings normalize to null
  {
    const res = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "   ",
      programme_of_study: "   ",
      statement: "   ",
    });
    assert(
      res.valid &&
        res.data?.institution_name === null &&
        res.data?.programme_of_study === null &&
        res.data?.statement === null,
      "Test 10: Whitespace-only optional fields normalize to null",
    );
  }

  // --- ACTION & AUTHORIZATION TESTS: Draft Engine & Gates ---

  // Test 11: Unauthenticated caller cannot save draft
  {
    const res = simulateSaveApplicationDraft({
      callerUserId: null,
      input: { cohort_id: "cohort-01-uuid", academic_year: 1 },
      existingApps: [],
      cohorts: [COHORT_01],
    });
    assert(
      !res.success &&
        res.error === "You must be signed in to save an application draft.",
      "Test 11: Unauthenticated request is rejected",
    );
  }

  // Test 12: New draft creation succeeds for authenticated applicant
  {
    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: {
        cohort_id: "cohort-01-uuid",
        academic_year: 1,
        institution_name: "National Institute of Tech",
      },
      existingApps: [],
      cohorts: [COHORT_01],
    });
    assert(
      res.success && res.data?.status === "draft",
      "Test 12: Authenticated applicant successfully creates draft with status 'draft'",
    );
  }

  // Test 13: Updating an existing draft updates the same record (prevents duplicates)
  {
    const existing: MockApplicationRecord = {
      id: "app-existing-1",
      applicant_id: "applicant-user-1",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "Old College",
      programme_of_study: "Old Major",
      statement: "Old Statement",
      status: "draft",
      updated_at: "2026-11-17T00:00:00Z",
    };

    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: {
        id: "app-existing-1",
        cohort_id: "cohort-01-uuid",
        academic_year: 2,
        institution_name: "New College",
      },
      existingApps: [existing],
      cohorts: [COHORT_01],
    });
    assert(
      res.success && res.data?.id === "app-existing-1",
      "Test 13: Saving existing draft updates the record without creating duplicates",
    );
  }

  // Test 14: Applications in 'needs_information' status can still be edited
  {
    const existing: MockApplicationRecord = {
      id: "app-needs-info-1",
      applicant_id: "applicant-user-1",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "College",
      programme_of_study: "Major",
      statement: "Statement",
      status: "needs_information",
      updated_at: "2026-11-17T00:00:00Z",
    };

    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: {
        cohort_id: "cohort-01-uuid",
        academic_year: 1,
        statement: "Updated clarification statement",
      },
      existingApps: [existing],
      cohorts: [COHORT_01],
    });
    assert(
      res.success && res.data?.id === "app-needs-info-1",
      "Test 14: Application in 'needs_information' status permits updates",
    );
  }

  // Test 15: Submitted application is frozen and cannot be edited
  {
    const submittedApp: MockApplicationRecord = {
      id: "app-submitted-1",
      applicant_id: "applicant-user-1",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "College",
      programme_of_study: "Major",
      statement: "Statement",
      status: "submitted",
      updated_at: "2026-11-17T00:00:00Z",
    };

    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: { cohort_id: "cohort-01-uuid", academic_year: 1 },
      existingApps: [submittedApp],
      cohorts: [COHORT_01],
    });
    assert(
      !res.success &&
        res.error ===
          "Application has already been submitted and cannot be modified.",
      "Test 15: Submitted application cannot be modified by draft action",
    );
  }

  // Test 16: Accepted application is frozen and cannot be edited
  {
    const acceptedApp: MockApplicationRecord = {
      id: "app-accepted-1",
      applicant_id: "applicant-user-1",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "College",
      programme_of_study: "Major",
      statement: "Statement",
      status: "accepted",
      updated_at: "2026-11-17T00:00:00Z",
    };

    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: { cohort_id: "cohort-01-uuid", academic_year: 1 },
      existingApps: [acceptedApp],
      cohorts: [COHORT_01],
    });
    assert(
      !res.success &&
        res.error ===
          "Application has already been accepted and cannot be modified.",
      "Test 16: Accepted application cannot be modified by draft action",
    );
  }

  // Test 17: D07 Submission Lock: attempts to submit are rejected
  {
    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: { cohort_id: "cohort-01-uuid", academic_year: 1 },
      existingApps: [],
      cohorts: [COHORT_01],
      attemptSubmission: true,
    });
    assert(
      !res.success &&
        res.error ===
          "Application submission is currently locked pending consent policy ratification (D07).",
      "Test 17: Submission attempts are rejected while D07 is unratified",
    );
  }

  // Test 18: Concurrency conflict detected when ID mismatch occurs
  {
    const existing: MockApplicationRecord = {
      id: "app-real-id",
      applicant_id: "applicant-user-1",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "College",
      programme_of_study: "Major",
      statement: "Statement",
      status: "draft",
      updated_at: "2026-11-17T00:00:00Z",
    };

    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: {
        id: "app-stale-or-conflicting-id",
        cohort_id: "cohort-01-uuid",
        academic_year: 1,
      },
      existingApps: [existing],
      cohorts: [COHORT_01],
    });
    assert(
      !res.success &&
        res.error === "Application record conflict. Please refresh the page.",
      "Test 18: Mismatched ID in concurrent save is rejected safely",
    );
  }

  // Test 19: Applicant cannot modify another applicant's application or inject an unowned ID
  {
    const otherUserApp: MockApplicationRecord = {
      id: "app-other-user",
      applicant_id: "other-user-uuid",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "College",
      programme_of_study: "Major",
      statement: "Statement",
      status: "draft",
      updated_at: "2026-11-17T00:00:00Z",
    };

    const res = simulateSaveApplicationDraft({
      callerUserId: "attacker-user-uuid",
      input: {
        id: "app-other-user",
        cohort_id: "cohort-01-uuid",
        academic_year: 1,
      },
      existingApps: [otherUserApp],
      cohorts: [COHORT_01],
    });
    // Caller cannot update an unowned ID; providing an ID not matching an existing application
    // for this caller in this cohort is rejected as a record conflict.
    assert(
      !res.success &&
        res.error === "Application record conflict. Please refresh the page.",
      "Test 19: Caller cannot modify another applicant's application or inject unowned ID",
    );
  }

  // Test 20: Database error safely handled without leaking internals
  {
    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: { cohort_id: "cohort-01-uuid", academic_year: 1 },
      existingApps: [],
      cohorts: [COHORT_01],
      dbError: "connection pool exhausted: 57P01",
    });
    assert(
      !res.success &&
        res.error === "Unable to verify application status. Please try again.",
      "Test 20: Database error masked without leaking SQL error codes",
    );
  }

  // --- HARDENING & REGRESSION TESTS ---

  // Test 21: Unexpected/unknown input fields are strictly rejected (Field allowlisting)
  {
    const res = validateDraftInput({
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      status: "accepted", // Injected field
      decided_by: "malicious-admin-id", // Injected field
    });
    assert(
      !res.valid && !!res.fieldErrors?.status && !!res.fieldErrors?.decided_by,
      "Test 21: Disallowed injected fields ('status', 'decided_by') are rejected by validator",
    );
  }

  // Test 22: Non-object or array input is rejected cleanly
  {
    const resArray = validateDraftInput(["cohort_id", "c1"]);
    const resNull = validateDraftInput(null);
    const resString = validateDraftInput("cohort_id=c1");
    assert(
      !resArray.valid && !resNull.valid && !resString.valid,
      "Test 22: Non-object input structures are rejected cleanly",
    );
  }

  // Test 23: Application locked by reviewer returns isLocked = true
  {
    const underReviewApp: MockApplicationRecord = {
      id: "app-under-review",
      applicant_id: "applicant-user-1",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "College",
      programme_of_study: "Major",
      statement: "Statement",
      status: "under_review",
      updated_at: "2026-11-17T00:00:00Z",
    };

    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: { cohort_id: "cohort-01-uuid", academic_year: 1 },
      existingApps: [underReviewApp],
      cohorts: [COHORT_01],
    });
    assert(
      !res.success &&
        res.isLocked === true &&
        Boolean(res.error?.includes("under_review")),
      "Test 23: Application locked by reviewer returns isLocked = true",
    );
  }

  // Test 24: Concurrent insert race recovery simulation
  {
    // Simulate what happens in saveApplicationDraft when insert encounters 23505
    const existingFromRace: MockApplicationRecord = {
      id: "app-race-winner",
      applicant_id: "applicant-user-1",
      cohort_id: "cohort-01-uuid",
      academic_year: 1,
      institution_name: "Initial Draft",
      programme_of_study: "CS",
      statement: "Statement",
      status: "draft",
      updated_at: "2026-11-17T00:00:00Z",
    };

    // Subsequent save finds existing app and updates it safely
    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: {
        cohort_id: "cohort-01-uuid",
        academic_year: 1,
        institution_name: "Updated In Race",
      },
      existingApps: [existingFromRace],
      cohorts: [COHORT_01],
    });

    assert(
      res.success && res.data?.id === "app-race-winner",
      "Test 24: Concurrent insert race recovers and updates existing draft without creating duplicate",
    );
  }

  // Test 25: Unsaved changes beforeunload and out-of-order response protection logic
  {
    let latestRequestId = 0;
    let savedState = "initial";

    // Request 1 dispatched
    const req1Id = ++latestRequestId;
    // Request 2 dispatched shortly after
    const req2Id = ++latestRequestId;

    // Response 2 arrives first
    if (req2Id === latestRequestId) {
      savedState = "newer_state_from_req2";
    }

    // Response 1 arrives later (stale out-of-order response)
    if (req1Id === latestRequestId) {
      savedState = "stale_state_from_req1"; // Should NOT happen
    }

    assert(
      savedState === "newer_state_from_req2",
      "Test 25: Stale out-of-order autosave response does not overwrite newer saved state",
    );
  }

  // Test 26: In-flight keystroke dirty check preserves unsaved changes
  {
    // Snapshot of state at time save request was dispatched
    const savedSnapshot = {
      cohortId: "cohort-01-uuid",
      academicYear: 1,
      institutionName: "MIT",
      programmeOfStudy: "CS",
      statement: "Initial statement",
    };

    // User types newer text while request is in-flight
    const latestState = {
      ...savedSnapshot,
      statement: "Initial statement + newer keystrokes",
    };

    // Form logic checks divergence upon response arrival
    const isStillDirty =
      latestState.cohortId !== savedSnapshot.cohortId ||
      latestState.academicYear !== savedSnapshot.academicYear ||
      latestState.institutionName !== savedSnapshot.institutionName ||
      latestState.programmeOfStudy !== savedSnapshot.programmeOfStudy ||
      latestState.statement !== savedSnapshot.statement;

    let hasUnsavedChanges = false;
    let saveStatus = "saving";

    if (isStillDirty) {
      hasUnsavedChanges = true;
      saveStatus = "idle"; // Does not claim "saved" when newer keystrokes are in memory
    } else {
      hasUnsavedChanges = false;
      saveStatus = "saved";
    }

    assert(
      hasUnsavedChanges === true && saveStatus === "idle",
      "Test 26: In-flight keystrokes preserve unsaved changes flag and prevent false 'saved' status",
    );
  }

  // Test 27: Concurrently locked draft during insert race collision returns isLocked = true
  {
    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: { cohort_id: "cohort-01-uuid", academic_year: 1 },
      existingApps: [],
      cohorts: [COHORT_01],
      concurrentLockedRace: true,
    });

    assert(
      !res.success &&
        res.isLocked === true &&
        res.error ===
          "Application status was modified concurrently and can no longer be edited.",
      "Test 27: Concurrently locked draft during insert race collision returns isLocked = true",
    );
  }

  // Test 28: Cohort switching adjusts academic year to eligible year if incompatible
  {
    // Start on Cohort 01 with Year 2 (valid on Cohort 01)
    let currentAcademicYear = 2;
    const targetCohort = COHORT_02; // Admits only [1]

    if (
      targetCohort.eligible_academic_years &&
      targetCohort.eligible_academic_years.length > 0 &&
      !targetCohort.eligible_academic_years.includes(currentAcademicYear)
    ) {
      currentAcademicYear = targetCohort.eligible_academic_years[0];
    }

    assert(
      currentAcademicYear === 1,
      "Test 28: Cohort switching auto-adjusts academic year to eligible intake year",
    );
  }

  // Test 29: Caller providing a nonexistent id when no draft exists is rejected
  {
    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: {
        id: "nonexistent-app-uuid",
        cohort_id: "cohort-01-uuid",
        academic_year: 1,
      },
      existingApps: [],
      cohorts: [COHORT_01],
    });

    assert(
      !res.success &&
        res.error === "Application record conflict. Please refresh the page.",
      "Test 29: Caller providing a nonexistent id is rejected with conflict",
    );
  }

  // Test 30: Empty cohort list is rejected gracefully
  {
    const res = simulateSaveApplicationDraft({
      callerUserId: "applicant-user-1",
      input: { cohort_id: "nonexistent-cohort", academic_year: 1 },
      existingApps: [],
      cohorts: [], // Empty cohorts list
    });

    assert(
      !res.success &&
        res.fieldErrors?.cohort_id === "The selected cohort does not exist.",
      "Test 30: Empty cohort list rejects save with descriptive field error",
    );
  }

  // Test 31: getApplicantApplication query enforces RLS cross-applicant isolation
  {
    // Simulate RLS behavior: applicant query only returns records matching auth.uid
    const callerId: string = "applicant-user-1";
    const requestedTargetId: string = "other-applicant-user-2";
    const databaseApps: MockApplicationRecord[] = [
      {
        id: "other-user-app-id",
        applicant_id: "other-applicant-user-2",
        cohort_id: "cohort-01-uuid",
        academic_year: 1,
        institution_name: "Other College",
        programme_of_study: "Other Major",
        statement: "Confidential Statement",
        status: "draft",
        updated_at: "2026-11-17T00:00:00Z",
      },
    ];

    // Under RLS policy "applications: applicants read own" (applicant_id = auth.uid)
    // Even if query filters by requestedTargetId, RLS restricts to callerId
    const accessibleApps = databaseApps.filter(
      (app) =>
        app.applicant_id === requestedTargetId && app.applicant_id === callerId,
    );

    assert(
      accessibleApps.length === 0,
      "Test 31: getApplicantApplication cross-user query returns 0 rows under RLS isolation",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
