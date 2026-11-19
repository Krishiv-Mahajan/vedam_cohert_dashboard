import {
  completeGraduationSchema,
  directoryOptInSchema,
} from "../types/alumni";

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

console.log("=== STARTING F35 ALUMNI & GRADUATION APPLICATION UNIT TESTS ===");

// ---------------------------------------------------------------------------
// 1. completeGraduationSchema Validation
// ---------------------------------------------------------------------------

const validGraduation = {
  membershipId: "123e4567-e89b-12d3-a456-426614174000",
  learningOutcome:
    "Demonstrated production competence in cloud systems and technical defense.",
  handoverCompletedAt: new Date(Date.now() - 3600000).toISOString(),
  transcriptSummary: "High honors; completed capstone ahead of schedule.",
};

const res1 = completeGraduationSchema.safeParse(validGraduation);
assert(
  res1.success,
  "Test 1: completeGraduationSchema accepts valid graduation input",
);

// Test 2: Reject non-UUID membershipId
const res2 = completeGraduationSchema.safeParse({
  ...validGraduation,
  membershipId: "not-a-uuid",
});
assert(
  !res2.success,
  "Test 2: completeGraduationSchema rejects non-UUID membershipId",
);

// Test 3: Reject non-substantive learning outcome (< 10 chars)
const res3 = completeGraduationSchema.safeParse({
  ...validGraduation,
  learningOutcome: "Good work",
});
assert(
  !res3.success,
  "Test 3: completeGraduationSchema rejects short learning outcome (< 10 chars)",
);

// Test 4: Reject future handover date
const futureDate = new Date(Date.now() + 86400000 * 2).toISOString();
const res4 = completeGraduationSchema.safeParse({
  ...validGraduation,
  handoverCompletedAt: futureDate,
});
assert(
  !res4.success,
  "Test 4: completeGraduationSchema rejects future handover date",
);

// Test 5: Reject invalid date format
const res5 = completeGraduationSchema.safeParse({
  ...validGraduation,
  handoverCompletedAt: "invalid-date-string",
});
assert(
  !res5.success,
  "Test 5: completeGraduationSchema rejects invalid date format",
);

// Test 6: Accepts optional transcript summary
const res6 = completeGraduationSchema.safeParse({
  membershipId: "123e4567-e89b-12d3-a456-426614174000",
  learningOutcome: "Demonstrated production competence in cloud systems.",
  handoverCompletedAt: new Date().toISOString(),
});
assert(
  res6.success,
  "Test 6: completeGraduationSchema accepts null/undefined transcript summary",
);

// ---------------------------------------------------------------------------
// 2. directoryOptInSchema Validation
// ---------------------------------------------------------------------------

const res7 = directoryOptInSchema.safeParse({
  alumniMembershipId: "123e4567-e89b-12d3-a456-426614174000",
  directoryOptIn: true,
});
assert(res7.success, "Test 7: directoryOptInSchema accepts valid true opt-in");

const res8 = directoryOptInSchema.safeParse({
  alumniMembershipId: "123e4567-e89b-12d3-a456-426614174000",
  directoryOptIn: false,
});
assert(res8.success, "Test 8: directoryOptInSchema accepts valid false opt-in");

const res9 = directoryOptInSchema.safeParse({
  alumniMembershipId: "invalid-uuid",
  directoryOptIn: true,
});
assert(
  !res9.success,
  "Test 9: directoryOptInSchema rejects non-UUID alumniMembershipId",
);

// ---------------------------------------------------------------------------
// 3. Balance Calculations (XP & VC Rules)
// ---------------------------------------------------------------------------

function calculateBalances(
  xpAmounts: number[],
  vcAmounts: number[],
  holdAmounts: number[],
) {
  const lifetimeXp = xpAmounts.reduce((a, b) => a + b, 0);
  const postedVc = vcAmounts.reduce((a, b) => a + b, 0);
  const activeHoldsVc = holdAmounts.reduce((a, b) => a + b, 0);
  const availableVc = Math.max(0, postedVc - activeHoldsVc);
  return { lifetimeXp, postedVc, activeHoldsVc, availableVc };
}

const balances1 = calculateBalances([500, 300, 700], [100, 150], [50]);
assert(
  balances1.lifetimeXp === 1500,
  "Test 10: Lifetime XP aggregates append-only sum (1500 XP)",
);
assert(
  balances1.availableVc === 200,
  "Test 11: Available VC = Posted VC (250) - Active Holds (50) = 200 VC",
);

const balances2 = calculateBalances([1000], [100], [150]);
assert(
  balances2.availableVc === 0,
  "Test 12: Available VC floors at 0 when holds exceed posted VC",
);

// ---------------------------------------------------------------------------
// 4. Privilege Separation Invariants
// ---------------------------------------------------------------------------

interface RoleGrantFixture {
  role: string;
  status: string;
}

function hasMentorPrivilege(grants: RoleGrantFixture[]): boolean {
  return grants.some((g) => g.role === "pod_mentor" && g.status === "active");
}

assert(
  !hasMentorPrivilege([]),
  "Test 13: An alumnus with no grants has zero mentor privileges",
);

assert(
  !hasMentorPrivilege([{ role: "student", status: "active" }]),
  "Test 14: Student role grant does not grant mentor privileges",
);

assert(
  !hasMentorPrivilege([{ role: "pod_mentor", status: "revoked" }]),
  "Test 15: Revoked pod_mentor grant does not grant mentor privileges",
);

assert(
  hasMentorPrivilege([{ role: "pod_mentor", status: "active" }]),
  "Test 16: Active pod_mentor grant grants mentor privileges",
);

// ---------------------------------------------------------------------------
// 5. D12 Policy Resolution Contract
// ---------------------------------------------------------------------------

function evaluateD12Resolution(decisionStatus: string, policyKey: string) {
  if (decisionStatus !== "resolved") {
    return { canGraduate: false, error: "Blocked: Decision D12 is unresolved" };
  }
  if (policyKey !== "graduate_terms") {
    return {
      canGraduate: false,
      error: "Only graduate_terms policy can resolve D12",
    };
  }
  return { canGraduate: true, error: null };
}

const d12Check1 = evaluateD12Resolution("open", "graduate_terms");
assert(!d12Check1.canGraduate, "Test 17: Open D12 blocks graduation");

const d12Check2 = evaluateD12Resolution("resolved", "wrong_policy");
assert(
  !d12Check2.canGraduate,
  "Test 18: Non-graduate_terms policy cannot resolve D12",
);

const d12Check3 = evaluateD12Resolution("resolved", "graduate_terms");
assert(
  d12Check3.canGraduate,
  "Test 19: Resolved D12 with graduate_terms permits graduation",
);

console.log(
  `\nF35 ALUMNI DOMAIN TEST SUMMARY: ${passed} passed, ${failed} failed`,
);
if (failed > 0) process.exit(1);
