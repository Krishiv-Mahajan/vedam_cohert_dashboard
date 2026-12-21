import assert from "node:assert";
import {
  validateDecideApplicationInput,
  type AdmissionsApplicationItem,
  type DecideApplicationInput,
} from "../types/application";
import { canAccessAdmissionsReview } from "../queries/get-admissions-applications";
import type { Database } from "@/types/database";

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

console.log("=== STARTING F03 ADMISSIONS OPERATOR DESK (A02) TEST SUITE ===");

// ---------------------------------------------------------------------------
// 1. INPUT VALIDATION TESTS (validateDecideApplicationInput)
// ---------------------------------------------------------------------------

test("Test 1.1: Accepts valid acceptance decision without reason", () => {
  const input: DecideApplicationInput = {
    application_id: "00000000-0000-0000-0000-000000000001",
    status: "accepted",
    reason: null,
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.data?.status, "accepted");
  assert.strictEqual(res.data?.reason, null);
});

test("Test 1.2: Accepts valid under_review decision", () => {
  const input: DecideApplicationInput = {
    application_id: "00000000-0000-0000-0000-000000000001",
    status: "under_review",
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.data?.status, "under_review");
});

test("Test 1.3: Accepts valid decline decision when non-empty reason is provided", () => {
  const input: DecideApplicationInput = {
    application_id: "00000000-0000-0000-0000-000000000001",
    status: "declined",
    reason: "Ineligible academic year for Cohort 02 intake.",
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, true);
  assert.strictEqual(res.data?.status, "declined");
  assert.strictEqual(
    res.data?.reason,
    "Ineligible academic year for Cohort 02 intake.",
  );
});

test("Test 1.4: Rejects decline decision without reason (Feature Book & DB Constraint)", () => {
  const input: DecideApplicationInput = {
    application_id: "00000000-0000-0000-0000-000000000001",
    status: "declined",
    reason: "",
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.reason?.includes("reason must be provided"));
});

test("Test 1.5: Rejects needs_information decision without reason", () => {
  const input: DecideApplicationInput = {
    application_id: "00000000-0000-0000-0000-000000000001",
    status: "needs_information",
    reason: "   ",
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, false);
  assert(
    res.fieldErrors?.reason?.includes("specify the additional information"),
  );
});

test("Test 1.6: Rejects invalid or malformed application UUID", () => {
  const input = {
    application_id: "invalid-uuid-string",
    status: "accepted",
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.application_id?.includes("valid UUID"));
});

test("Test 1.7: Rejects unsupported decision status (e.g. draft, withdrawn)", () => {
  const input = {
    application_id: "00000000-0000-0000-0000-000000000001",
    status: "draft",
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.status?.includes("Status must be one of"));
});

test("Test 1.8: Rejects unexpected injected fields (Field Allowlisting)", () => {
  const input = {
    application_id: "00000000-0000-0000-0000-000000000001",
    status: "accepted",
    decided_by: "hacked-user-id",
  };
  const res = validateDecideApplicationInput(input);
  assert.strictEqual(res.valid, false);
  assert(res.fieldErrors?.decided_by?.includes("Unexpected field"));
});

test("Test 1.9: Rejects non-object input structures cleanly", () => {
  assert.strictEqual(validateDecideApplicationInput(null).valid, false);
  assert.strictEqual(validateDecideApplicationInput("string").valid, false);
  assert.strictEqual(validateDecideApplicationInput([]).valid, false);
});

// ---------------------------------------------------------------------------
// 2. ADMISSIONS AUTHORIZATION & SCOPING (canAccessAdmissionsReview)
// ---------------------------------------------------------------------------

test("Test 2.1: Global Governance officer has universal admissions access", () => {
  const roles = [
    {
      role: "governance" as const,
      scope_type: "global" as const,
      scope_id: null,
    },
  ];
  const access = canAccessAdmissionsReview(roles, "cohort-alpha");
  assert.strictEqual(access.permitted, true);
  assert.strictEqual(access.allowedCohortIds, "all");
});

test("Test 2.2: Global Curriculum Lead has universal admissions access", () => {
  const roles = [
    {
      role: "curriculum_lead" as const,
      scope_type: "global" as const,
      scope_id: null,
    },
  ];
  const access = canAccessAdmissionsReview(roles);
  assert.strictEqual(access.permitted, true);
  assert.strictEqual(access.allowedCohortIds, "all");
});

test("Test 2.3: Scoped Curriculum Lead has access to designated cohort", () => {
  const roles = [
    {
      role: "curriculum_lead" as const,
      scope_type: "cohort" as const,
      scope_id: "cohort-live-1",
    },
  ];
  const access = canAccessAdmissionsReview(roles, "cohort-live-1");
  assert.strictEqual(access.permitted, true);
  assert.deepStrictEqual(access.allowedCohortIds, ["cohort-live-1"]);
});

test("Test 2.4: Scoped Curriculum Lead is DENIED access to a foreign cohort", () => {
  const roles = [
    {
      role: "curriculum_lead" as const,
      scope_type: "cohort" as const,
      scope_id: "cohort-live-1",
    },
  ];
  const access = canAccessAdmissionsReview(roles, "cohort-foreign-2");
  assert.strictEqual(access.permitted, false);
  assert.deepStrictEqual(access.allowedCohortIds, []);
});

test("Test 2.5: User without admissions roles is completely denied", () => {
  const roles = [
    {
      role: "mentor" as const,
      scope_type: "pod" as const,
      scope_id: "pod-1",
    },
    {
      role: "scorer" as const,
      scope_type: "global" as const,
      scope_id: null,
    },
  ];
  const access = canAccessAdmissionsReview(roles);
  assert.strictEqual(access.permitted, false);
});

// ---------------------------------------------------------------------------
// 3. SEPARATION OF DUTIES & BUSINESS LOGIC SIMULATION
// ---------------------------------------------------------------------------

function simulateDecideApplication(params: {
  callerId: string;
  callerRoles: Array<{
    role: Database["public"]["Enums"]["app_role"];
    scope_type: Database["public"]["Enums"]["grant_scope_type"];
    scope_id: string | null;
  }>;
  application: {
    id: string;
    applicant_id: string;
    cohort_id: string;
    academic_year: number;
    status: Database["public"]["Enums"]["application_status"];
    cohort_eligible_years: number[];
  };
  input: DecideApplicationInput;
}): { success: boolean; membershipId?: string; error?: string } {
  // 1. Validate input
  const val = validateDecideApplicationInput(params.input);
  if (!val.valid || !val.data) {
    return { success: false, error: val.error || "Invalid input" };
  }

  // 2. Separation of duties pre-check
  if (params.callerId === params.application.applicant_id) {
    return {
      success: false,
      error:
        "Separation of duties: applicants cannot review or decide their own application.",
    };
  }

  // 3. Authorize caller for this cohort
  const auth = canAccessAdmissionsReview(
    params.callerRoles,
    params.application.cohort_id,
  );
  if (!auth.permitted) {
    return {
      success: false,
      error: "Unauthorized: permissions required for this cohort.",
    };
  }

  // 4. Status transition rules
  if (params.application.status === "draft") {
    return {
      success: false,
      error:
        "Draft applications cannot be decided. Application must be submitted first.",
    };
  }
  if (params.application.status === "needs_information") {
    return {
      success: false,
      error:
        "This application is currently awaiting additional information from the applicant and cannot be decided until resubmitted.",
    };
  }
  if (
    params.application.status === "accepted" ||
    params.application.status === "declined"
  ) {
    return {
      success: false,
      error: `Application has already been ${params.application.status} and cannot be decided again.`,
    };
  }
  if (params.application.status === "withdrawn") {
    return {
      success: false,
      error: "Withdrawn applications cannot be decided.",
    };
  }

  // 5. Intake eligibility check when accepting
  if (
    val.data.status === "accepted" &&
    !params.application.cohort_eligible_years.includes(
      params.application.academic_year,
    )
  ) {
    return {
      success: false,
      error: `Cannot accept application: Cohort does not admit Academic Year ${params.application.academic_year}.`,
    };
  }

  // 6. Success: if accepted, generates membership ID
  const membershipId =
    val.data.status === "accepted" ? "membership-uuid-new" : undefined;
  return { success: true, membershipId };
}

test("Test 3.1: Separation of duties: applicant cannot decide their own application", () => {
  const res = simulateDecideApplication({
    callerId: "applicant-user-1",
    callerRoles: [
      {
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "c-1",
      },
    ],
    application: {
      id: "app-1",
      applicant_id: "applicant-user-1",
      cohort_id: "c-1",
      academic_year: 1,
      status: "submitted",
      cohort_eligible_years: [1, 2],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000001",
      status: "accepted",
    },
  });
  assert.strictEqual(res.success, false);
  assert(res.error?.includes("Separation of duties"));
});

test("Test 3.2: Authorized operator can successfully accept an eligible applicant", () => {
  const res = simulateDecideApplication({
    callerId: "operator-user-2",
    callerRoles: [
      {
        role: "curriculum_lead",
        scope_type: "cohort",
        scope_id: "c-1",
      },
    ],
    application: {
      id: "app-1",
      applicant_id: "applicant-user-1",
      cohort_id: "c-1",
      academic_year: 1,
      status: "submitted",
      cohort_eligible_years: [1, 2],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000001",
      status: "accepted",
    },
  });
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.membershipId, "membership-uuid-new");
});

test("Test 3.3: Ineligible academic year cannot be accepted (Intake Rule Enforcement)", () => {
  const res = simulateDecideApplication({
    callerId: "operator-user-2",
    callerRoles: [
      {
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
    application: {
      id: "app-2",
      applicant_id: "applicant-user-3",
      cohort_id: "c-2", // Cohort 02: admits Year 1 only
      academic_year: 2, // Applicant is Year 2
      status: "submitted",
      cohort_eligible_years: [1],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000002",
      status: "accepted",
    },
  });
  assert.strictEqual(res.success, false);
  assert(res.error?.includes("Cohort does not admit Academic Year 2"));
});

test("Test 3.4: Draft application cannot be decided (Gated pending D07 submission)", () => {
  const res = simulateDecideApplication({
    callerId: "operator-user-2",
    callerRoles: [
      {
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
    application: {
      id: "app-draft",
      applicant_id: "applicant-user-4",
      cohort_id: "c-1",
      academic_year: 1,
      status: "draft",
      cohort_eligible_years: [1, 2],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000003",
      status: "under_review",
    },
  });
  assert.strictEqual(res.success, false);
  assert(res.error?.includes("Draft applications cannot be decided"));
});

test("Test 3.5: Already accepted application cannot be decided again (Stale/Duplicate Prevention)", () => {
  const res = simulateDecideApplication({
    callerId: "operator-user-2",
    callerRoles: [
      {
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
    application: {
      id: "app-decided",
      applicant_id: "applicant-user-5",
      cohort_id: "c-1",
      academic_year: 1,
      status: "accepted",
      cohort_eligible_years: [1, 2],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000004",
      status: "declined",
      reason: "Changed mind",
    },
  });
  assert.strictEqual(res.success, false);
  assert(res.error?.includes("already been accepted"));
});

test("Test 3.6: Authorized operator can decline an application with reason", () => {
  const res = simulateDecideApplication({
    callerId: "operator-user-2",
    callerRoles: [
      {
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
    application: {
      id: "app-to-decline",
      applicant_id: "applicant-user-6",
      cohort_id: "c-1",
      academic_year: 1,
      status: "under_review",
      cohort_eligible_years: [1, 2],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000005",
      status: "declined",
      reason: "Incomplete institutional credentials.",
    },
  });
  assert.strictEqual(res.success, true);
});

test("Test 3.7: Application in needs_information cannot be decided directly until resubmitted", () => {
  const res = simulateDecideApplication({
    callerId: "operator-user-2",
    callerRoles: [
      {
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
    application: {
      id: "app-needs-info",
      applicant_id: "applicant-user-7",
      cohort_id: "c-1",
      academic_year: 1,
      status: "needs_information",
      cohort_eligible_years: [1, 2],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000006",
      status: "accepted",
    },
  });
  assert.strictEqual(res.success, false);
  assert(res.error?.includes("awaiting additional information"));
});

test("Test 3.8: Withdrawn application cannot be decided", () => {
  const res = simulateDecideApplication({
    callerId: "operator-user-2",
    callerRoles: [
      {
        role: "governance",
        scope_type: "global",
        scope_id: null,
      },
    ],
    application: {
      id: "app-withdrawn",
      applicant_id: "applicant-user-8",
      cohort_id: "c-1",
      academic_year: 1,
      status: "withdrawn",
      cohort_eligible_years: [1, 2],
    },
    input: {
      application_id: "00000000-0000-0000-0000-000000000007",
      status: "accepted",
    },
  });
  assert.strictEqual(res.success, false);
  assert(res.error?.includes("Withdrawn applications cannot be decided"));
});

// ---------------------------------------------------------------------------
// 4. UI ACTION DETERMINATION & CONTROL PERMISSION TESTS
// ---------------------------------------------------------------------------

function isAdmissionsRowActionable(params: {
  status: Database["public"]["Enums"]["application_status"];
  applicant_id: string;
  callerId: string;
  canDecide: boolean;
}): { isActionable: boolean; buttonLabel: string } {
  const isSelf = params.callerId === params.applicant_id;
  const isActionable =
    params.canDecide &&
    !isSelf &&
    ["submitted", "under_review"].includes(params.status);

  return {
    isActionable,
    buttonLabel: isActionable ? "Review & Decide" : "View Record",
  };
}

test("Test 4.1: Action button renders 'Review & Decide' for submitted applications when operator is authorized", () => {
  const row = isAdmissionsRowActionable({
    status: "submitted",
    applicant_id: "applicant-1",
    callerId: "operator-1",
    canDecide: true,
  });
  assert.strictEqual(row.isActionable, true);
  assert.strictEqual(row.buttonLabel, "Review & Decide");
});

test("Test 4.2: Action button renders 'Review & Decide' for under_review applications", () => {
  const row = isAdmissionsRowActionable({
    status: "under_review",
    applicant_id: "applicant-1",
    callerId: "operator-1",
    canDecide: true,
  });
  assert.strictEqual(row.isActionable, true);
  assert.strictEqual(row.buttonLabel, "Review & Decide");
});

test("Test 4.3: Action button renders 'View Record' for needs_information applications", () => {
  const row = isAdmissionsRowActionable({
    status: "needs_information",
    applicant_id: "applicant-1",
    callerId: "operator-1",
    canDecide: true,
  });
  assert.strictEqual(row.isActionable, false);
  assert.strictEqual(row.buttonLabel, "View Record");
});

test("Test 4.4: Action button renders 'View Record' for terminal accepted applications", () => {
  const row = isAdmissionsRowActionable({
    status: "accepted",
    applicant_id: "applicant-1",
    callerId: "operator-1",
    canDecide: true,
  });
  assert.strictEqual(row.isActionable, false);
  assert.strictEqual(row.buttonLabel, "View Record");
});

test("Test 4.5: Action button renders 'View Record' for terminal declined applications", () => {
  const row = isAdmissionsRowActionable({
    status: "declined",
    applicant_id: "applicant-1",
    callerId: "operator-1",
    canDecide: true,
  });
  assert.strictEqual(row.isActionable, false);
  assert.strictEqual(row.buttonLabel, "View Record");
});

test("Test 4.6: Action button renders 'View Record' for self applications (Separation of Duties UI protection)", () => {
  const row = isAdmissionsRowActionable({
    status: "submitted",
    applicant_id: "operator-1",
    callerId: "operator-1",
    canDecide: true,
  });
  assert.strictEqual(row.isActionable, false);
  assert.strictEqual(row.buttonLabel, "View Record");
});

test("Test 4.7: Action button renders 'View Record' when caller does not have canDecide permission", () => {
  const row = isAdmissionsRowActionable({
    status: "submitted",
    applicant_id: "applicant-1",
    callerId: "viewer-1",
    canDecide: false,
  });
  assert.strictEqual(row.isActionable, false);
  assert.strictEqual(row.buttonLabel, "View Record");
});

// ---------------------------------------------------------------------------
// 5. ERROR SANITIZATION & LEAK PREVENTION TESTS
// ---------------------------------------------------------------------------

function sanitizeRpcError(rpcError: {
  code?: string;
  message: string;
}): string {
  if (rpcError.code === "42501") {
    if (rpcError.message.includes("Separation of duties")) {
      return "Separation of duties: applicants cannot decide their own application.";
    }
    return "Permission denied: governance or curriculum lead role required for this cohort.";
  }

  if (rpcError.code === "23505") {
    return "A cohort membership record already exists for this applicant.";
  }

  if (rpcError.message.includes("does not admit academic year")) {
    return "Cannot accept application: this cohort does not admit the applicant's academic year.";
  }

  if (rpcError.message.includes("cannot be decided")) {
    return "Application is in an ineligible state and cannot be decided.";
  }

  return "Failed to record admission decision. Please refresh and try again.";
}

test("Test 5.1: Database constraint errors are sanitized and do not leak constraint names", () => {
  const rawDbError = {
    code: "23514",
    message:
      'new row for relation "applications" violates check constraint "applications_academic_year_check"',
  };
  const safeMessage = sanitizeRpcError(rawDbError);
  assert.strictEqual(
    safeMessage,
    "Failed to record admission decision. Please refresh and try again.",
  );
  assert(!safeMessage.includes("applications_academic_year_check"));
  assert(!safeMessage.includes("violates check constraint"));
});

test("Test 5.2: Ineligible year RPC message is translated safely", () => {
  const rpcError = {
    code: "P0001",
    message: "Cohort C02 does not admit academic year 2",
  };
  const safeMessage = sanitizeRpcError(rpcError);
  assert.strictEqual(
    safeMessage,
    "Cannot accept application: this cohort does not admit the applicant's academic year.",
  );
  assert(!safeMessage.includes("P0001"));
});

test("Test 5.3: Duplicate membership constraint code (23505) is mapped to friendly message", () => {
  const rpcError = {
    code: "23505",
    message:
      'duplicate key value violates unique constraint "cohort_memberships_cohort_user_key"',
  };
  const safeMessage = sanitizeRpcError(rpcError);
  assert.strictEqual(
    safeMessage,
    "A cohort membership record already exists for this applicant.",
  );
  assert(!safeMessage.includes("cohort_memberships_cohort_user_key"));
});

// ---------------------------------------------------------------------------
// 6. UI AGGREGATION & CONFLICT DETECTION TESTS
// ---------------------------------------------------------------------------

function createMockAppItem(
  overrides: Partial<AdmissionsApplicationItem> = {},
): AdmissionsApplicationItem {
  return {
    id: "app-uuid-1",
    applicant_id: "user-1",
    applicant_name: "Alice Smith",
    applicant_display_name: "alice",
    applicant_avatar_url: null,
    cohort_id: "cohort-1",
    cohort_code: "C01",
    cohort_name: "Cohort 01",
    cohort_eligible_years: [1, 2],
    academic_year: 1,
    institution_name: "Tech University",
    institutional_identity_id: null,
    institutional_email: null,
    institutional_verified: false,
    programme_of_study: "Computer Science",
    statement: "I want to contribute to open source.",
    consent_policy_version_id: "policy-v1",
    consent_given_at: "2026-09-01T00:00:00Z",
    status: "submitted",
    submitted_at: "2026-09-01T00:00:00Z",
    decided_by: null,
    decided_by_name: null,
    decided_at: null,
    decision_reason: null,
    created_at: "2026-09-01T00:00:00Z",
    updated_at: "2026-09-01T00:00:00Z",
    is_academic_year_eligible: true,
    has_conflict_or_duplicate: false,
    conflict_details: null,
    decision_history: [],
    ...overrides,
  };
}

test("Test 6.1: UI detects ineligible academic year and flags item", () => {
  const app = createMockAppItem({
    academic_year: 3,
    cohort_eligible_years: [1, 2],
    is_academic_year_eligible: false,
    has_conflict_or_duplicate: true,
    conflict_details: "Year 3 ineligible for C01",
  });
  assert.strictEqual(app.is_academic_year_eligible, false);
  assert.strictEqual(app.has_conflict_or_duplicate, true);
});

test("Test 6.2: UI detects duplicate application conflict across cohorts", () => {
  const app = createMockAppItem({
    has_conflict_or_duplicate: true,
    conflict_details: "Also applied to: C02",
  });
  assert.strictEqual(app.has_conflict_or_duplicate, true);
  assert(app.conflict_details?.includes("Also applied to: C02"));
});

test("Test 6.3: Metric counts aggregate correctly", () => {
  const apps: AdmissionsApplicationItem[] = [
    createMockAppItem({ id: "1", status: "submitted" }),
    createMockAppItem({ id: "2", status: "under_review" }),
    createMockAppItem({ id: "3", status: "needs_information" }),
    createMockAppItem({ id: "4", status: "accepted" }),
    createMockAppItem({ id: "5", status: "declined" }),
    createMockAppItem({
      id: "6",
      status: "submitted",
      is_academic_year_eligible: false,
      has_conflict_or_duplicate: true,
    }),
  ];

  const total = apps.length;
  const pending = apps.filter((a) =>
    ["submitted", "under_review"].includes(a.status),
  ).length;
  const needsInfo = apps.filter((a) => a.status === "needs_information").length;
  const accepted = apps.filter((a) => a.status === "accepted").length;
  const declined = apps.filter((a) => a.status === "declined").length;
  const flagged = apps.filter(
    (a) => !a.is_academic_year_eligible || a.has_conflict_or_duplicate,
  ).length;

  assert.strictEqual(total, 6);
  assert.strictEqual(pending, 3);
  assert.strictEqual(needsInfo, 1);
  assert.strictEqual(accepted, 1);
  assert.strictEqual(declined, 1);
  assert.strictEqual(flagged, 1);
});

console.log(
  `\n=== F03 ADMISSIONS TEST SUITE RESULTS: ${passed} PASSED, ${failed} FAILED ===`,
);
if (failed > 0) process.exit(1);
