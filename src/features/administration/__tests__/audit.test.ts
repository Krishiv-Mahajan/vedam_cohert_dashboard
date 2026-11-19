import {
  auditFilterSchema,
  auditExportSchema,
  type AuditEventItem,
} from "../types/audit";
import {
  sanitizeAuditMetadata,
  formatActionBadge,
  resolveEntityLink,
  formatAuditEventsAsCSV,
} from "../utils/audit-sanitizer";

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

console.log("=== STARTING F34 AUDIT TRAIL APPLICATION UNIT TESTS ===");

// ---------------------------------------------------------------------------
// 1. Audit Filter Schema Validation
// ---------------------------------------------------------------------------

const validFilter = auditFilterSchema.safeParse({
  entityTable: "role_grants",
  page: "2",
  pageSize: "50",
  searchQuery: "governance audit",
});
assert(
  validFilter.success &&
    validFilter.data.page === 2 &&
    validFilter.data.pageSize === 50,
  "Test 1: auditFilterSchema coerces string numbers and defaults properly",
);

// Bounded limit: pageSize must be between 10 and 100
const invalidPageSize = auditFilterSchema.safeParse({
  pageSize: 500, // exceeds max 100
});
assert(
  !invalidPageSize.success,
  "Test 2: auditFilterSchema rejects pageSize > 100 (bounded pagination)",
);

const zeroPage = auditFilterSchema.safeParse({
  page: 0, // min 1
});
assert(!zeroPage.success, "Test 3: auditFilterSchema rejects page < 1");

// ---------------------------------------------------------------------------
// 2. Audit Export Schema Validation
// ---------------------------------------------------------------------------

const validExport = auditExportSchema.safeParse({
  format: "csv",
  limit: 250,
});
assert(
  validExport.success && validExport.data.limit === 250,
  "Test 4: auditExportSchema validates csv format and limit",
);

const validJsonExport = auditExportSchema.safeParse({
  format: "json",
  limit: "1000",
});
assert(
  validJsonExport.success && validJsonExport.data.limit === 1000,
  "Test 5: auditExportSchema validates json format and coerces limit 1000",
);

const excessiveExport = auditExportSchema.safeParse({
  limit: 5000, // exceeds max 1000
});
assert(
  !excessiveExport.success,
  "Test 6: auditExportSchema rejects export limit > 1000 (prevents unbounded exports)",
);

// ---------------------------------------------------------------------------
// 3. Metadata Sanitizer (Zero Secret & Credential Leakage)
// ---------------------------------------------------------------------------

const dirtyMetadata = {
  configured_by: "admin",
  auth_token: "secret_token_12345",
  jwt_secret: "super_secret_jwt",
  api_key: "api_key_abcdef",
  nested: {
    user_password_hash: "hash_xyz",
    safe_counter: 42,
    connection_details: {
      client_secret: "oauth_secret",
      session_cookie: "cookie_id_999",
    },
  },
  array_payload: [{ bearer_token: "token_111", title: "Valid Event Title" }],
};

const sanitized = sanitizeAuditMetadata(dirtyMetadata);

assert(
  sanitized.configured_by === "admin",
  "Test 7: sanitizeAuditMetadata preserves safe business attributes",
);
assert(
  sanitized.auth_token === "[REDACTED]" &&
    sanitized.jwt_secret === "[REDACTED]" &&
    sanitized.api_key === "[REDACTED]",
  "Test 8: sanitizeAuditMetadata redacts top-level tokens, secrets, and keys",
);

const nestedObj = sanitized.nested as Record<string, unknown>;
assert(
  nestedObj.safe_counter === 42 &&
    nestedObj.user_password_hash === "[REDACTED]",
  "Test 9: sanitizeAuditMetadata redacts nested credentials while preserving safe numbers",
);

const deepCreds = nestedObj.connection_details as Record<string, unknown>;
assert(
  deepCreds.client_secret === "[REDACTED]" &&
    deepCreds.session_cookie === "[REDACTED]",
  "Test 10: sanitizeAuditMetadata deeply redacts credentials and cookies",
);

const arrayPayload = sanitized.array_payload as Array<Record<string, unknown>>;
assert(
  arrayPayload[0].bearer_token === "[REDACTED]" &&
    arrayPayload[0].title === "Valid Event Title",
  "Test 11: sanitizeAuditMetadata redacts sensitive items in arrays",
);

// ---------------------------------------------------------------------------
// 4. Action Badge Classification & Formatting
// ---------------------------------------------------------------------------

const approveBadge = formatActionBadge("policy.version.approved");
assert(
  approveBadge.category === "approve" &&
    approveBadge.label === "Policy Version Approved",
  "Test 12: formatActionBadge categorizes approval actions accurately",
);

const executeBadge = formatActionBadge("import.executed");
assert(
  executeBadge.category === "execute" &&
    executeBadge.label === "Import Executed",
  "Test 13: formatActionBadge categorizes execution actions accurately",
);

const revokeBadge = formatActionBadge("role_grants.revoked");
assert(
  revokeBadge.category === "cancel" &&
    revokeBadge.label === "Role Grants Revoked",
  "Test 14: formatActionBadge categorizes revocation/cancellation actions",
);

// ---------------------------------------------------------------------------
// 5. Entity Link Resolution
// ---------------------------------------------------------------------------

const cohortLink = resolveEntityLink(
  "cohorts",
  "c0000000-0000-0000-0000-000000000001",
);
assert(
  cohortLink === "/settings/cohorts/c0000000-0000-0000-0000-000000000001",
  "Test 15: resolveEntityLink produces valid cohort route URL",
);

const policyLink = resolveEntityLink(
  "policy_versions",
  "p0000000-0000-0000-0000-000000000001",
);
assert(
  policyLink === "/settings/policies/p0000000-0000-0000-0000-000000000001",
  "Test 16: resolveEntityLink produces valid policy version route URL",
);

const unknownLink = resolveEntityLink("unknown_table", "12345");
assert(
  unknownLink === null,
  "Test 17: resolveEntityLink returns null for unmapped entities",
);

// ---------------------------------------------------------------------------
// 6. CSV Export Formatter
// ---------------------------------------------------------------------------

const sampleEvents: AuditEventItem[] = [
  {
    id: "101",
    occurredAt: "2026-11-19T10:00:00.000Z",
    actorId: "a0000000-0000-0000-0000-000000000001",
    actorName: "Lead Auditor, Alice",
    actorEmail: "alice@vedam.org",
    actorRole: "governance",
    action: "policy.approved",
    entityTable: "policy_versions",
    entityId: "p0000000-0000-0000-0000-000000000001",
    entityKey: "v1.0",
    cohortId: null,
    cohortCode: null,
    cohortName: null,
    reason: "Approved baseline, with commas",
    policyVersionId: "p0000000-0000-0000-0000-000000000001",
    policyVersionNumber: 1,
    requestId: "req-1",
    metadata: { version: 1 },
  },
];

const csvOutput = formatAuditEventsAsCSV(sampleEvents);
const lines = csvOutput.split("\n");

assert(
  lines.length === 2,
  "Test 18: formatAuditEventsAsCSV produces header and 1 row",
);
assert(
  lines[0].startsWith("Event ID,Timestamp (UTC),Actor Name"),
  "Test 19: CSV header contains expected audit columns",
);
assert(
  lines[1].includes('"Lead Auditor, Alice"') &&
    lines[1].includes('"Approved baseline, with commas"'),
  "Test 20: CSV properly quotes fields containing commas",
);

// ---------------------------------------------------------------------------
// 7. Deterministic Ordering Simulation
// ---------------------------------------------------------------------------

const unorderedEvents = [
  { id: 2, occurred_at: "2026-11-19T10:00:00.000Z" },
  { id: 1, occurred_at: "2026-11-19T10:00:00.000Z" }, // same timestamp, lower id
  { id: 3, occurred_at: "2026-11-19T11:00:00.000Z" }, // later timestamp
];

const ordered = [...unorderedEvents].sort((a, b) => {
  const timeDiff =
    new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime();
  if (timeDiff !== 0) return timeDiff;
  return b.id - a.id;
});

assert(
  ordered[0].id === 3 && ordered[1].id === 2 && ordered[2].id === 1,
  "Test 21: Deterministic ordering (occurred_at desc, id desc) sorts identically timestamped events stably",
);

console.log(`\nF34 AUDIT TEST SUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
