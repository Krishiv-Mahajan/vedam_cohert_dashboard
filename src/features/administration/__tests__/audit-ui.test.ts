import { formatActionBadge, resolveEntityLink } from "../utils/audit-sanitizer";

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

console.log("=== STARTING F34 AUDIT UI / LOGIC UNIT TESTS ===");

// ---------------------------------------------------------------------------
// 1. Action Badge Classification Styles
// ---------------------------------------------------------------------------

const actionsToTest = [
  { action: "policy.approved", expectedCat: "approve" },
  { action: "cohort.admitted", expectedCat: "approve" },
  { action: "project.verified", expectedCat: "approve" },
  { action: "import.executed", expectedCat: "execute" },
  { action: "rows.applied", expectedCat: "execute" },
  { action: "role_grants.insert", expectedCat: "create" },
  { action: "policy_draft.created", expectedCat: "create" },
  { action: "cohort.configured", expectedCat: "create" },
  { action: "import.cancelled", expectedCat: "cancel" },
  { action: "policy.withdrawn", expectedCat: "cancel" },
  { action: "role_grant.revoked", expectedCat: "cancel" },
  { action: "claim.rejected", expectedCat: "cancel" },
  { action: "record.delete", expectedCat: "delete" },
  { action: "role_grants.update", expectedCat: "update" },
];

for (const t of actionsToTest) {
  const badge = formatActionBadge(t.action);
  assert(
    badge.category === t.expectedCat && Boolean(badge.badgeClasses),
    `Test 1: Action '${t.action}' categorizes as '${t.expectedCat}' with valid styles`,
  );
}

// ---------------------------------------------------------------------------
// 2. Scope Evaluation Simulation (Auditor Authority)
// ---------------------------------------------------------------------------

function evaluateAuditorAccess(params: {
  userRoles: Array<{
    role: string;
    scopeType: string;
    scopeId?: string | null;
  }>;
  targetCohortId: string | null;
}): { canView: boolean; auditScope: "global" | "cohort" | "none" } {
  const activeGrant = params.userRoles.find((g) =>
    ["governance", "platform_admin"].includes(g.role),
  );

  if (!activeGrant) {
    return { canView: false, auditScope: "none" };
  }

  if (activeGrant.scopeType === "global") {
    return { canView: true, auditScope: "global" };
  }

  if (
    activeGrant.scopeType === "cohort" &&
    activeGrant.scopeId === params.targetCohortId
  ) {
    return { canView: true, auditScope: "cohort" };
  }

  return { canView: false, auditScope: "cohort" };
}

// Case A: Global governance officer inspects any cohort or global event
const evalA = evaluateAuditorAccess({
  userRoles: [{ role: "governance", scopeType: "global" }],
  targetCohortId: "cohort_1",
});
assert(
  evalA.canView && evalA.auditScope === "global",
  "Test 2: Global governance auditor has full view authority across cohorts",
);

// Case B: Cohort 1 auditor inspects Cohort 1 event
const evalB = evaluateAuditorAccess({
  userRoles: [{ role: "governance", scopeType: "cohort", scopeId: "cohort_1" }],
  targetCohortId: "cohort_1",
});
assert(
  evalB.canView && evalB.auditScope === "cohort",
  "Test 3: Cohort-scoped auditor can inspect events within their assigned cohort",
);

// Case C: Cohort 1 auditor attempts to inspect Cohort 2 event
const evalC = evaluateAuditorAccess({
  userRoles: [{ role: "governance", scopeType: "cohort", scopeId: "cohort_1" }],
  targetCohortId: "cohort_2",
});
assert(
  !evalC.canView,
  "Test 4: Cohort-scoped auditor is strictly blocked from other cohorts (Cohort Isolation)",
);

// Case D: Student or mentor attempts to access audit trail
const evalD = evaluateAuditorAccess({
  userRoles: [{ role: "student", scopeType: "cohort", scopeId: "cohort_1" }],
  targetCohortId: "cohort_1",
});
assert(
  !evalD.canView && evalD.auditScope === "none",
  "Test 5: Non-auditor roles are completely blocked from audit trail",
);

// ---------------------------------------------------------------------------
// 3. Pagination Math Verification
// ---------------------------------------------------------------------------

function calculatePagination(
  totalCount: number,
  page: number,
  pageSize: number,
) {
  const totalPages = Math.ceil(totalCount / pageSize);
  const safePage = Math.max(1, Math.min(page, totalPages || 1));
  const startItem = totalCount > 0 ? (safePage - 1) * pageSize + 1 : 0;
  const endItem = Math.min(safePage * pageSize, totalCount);
  return { totalPages, safePage, startItem, endItem };
}

const p1 = calculatePagination(105, 1, 25);
assert(
  p1.totalPages === 5 && p1.startItem === 1 && p1.endItem === 25,
  "Test 6: Page 1 calculation accurate (1 to 25 of 105)",
);

const p5 = calculatePagination(105, 5, 25);
assert(
  p5.totalPages === 5 && p5.startItem === 101 && p5.endItem === 105,
  "Test 7: Page 5 (last page) calculation accurate (101 to 105 of 105)",
);

const pEmpty = calculatePagination(0, 1, 25);
assert(
  pEmpty.totalPages === 0 && pEmpty.startItem === 0 && pEmpty.endItem === 0,
  "Test 8: Empty dataset pagination returns 0 items cleanly",
);

// ---------------------------------------------------------------------------
// 4. Entity Navigation Link Resolution
// ---------------------------------------------------------------------------

const entities = [
  { table: "cohorts", id: "uuid-1", expected: "/settings/cohorts/uuid-1" },
  {
    table: "policy_versions",
    id: "uuid-2",
    expected: "/settings/policies/uuid-2",
  },
  { table: "approval_requests", id: "uuid-3", expected: "/approvals/uuid-3" },
  { table: "import_jobs", id: "uuid-4", expected: "/settings/imports/uuid-4" },
  { table: "role_grants", id: "uuid-5", expected: "/settings/roles" },
  { table: "unknown", id: "uuid-6", expected: null },
];

for (const ent of entities) {
  const url = resolveEntityLink(ent.table, ent.id);
  assert(
    url === ent.expected,
    `Test 9: resolveEntityLink(${ent.table}) yields expected link: ${url}`,
  );
}

console.log(`\nF34 AUDIT UI SUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
