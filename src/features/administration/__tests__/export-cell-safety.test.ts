import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatAuditEventsAsCSV } from "../utils/audit-sanitizer";
import { formatSystemSettingsAsCSV } from "../utils/system-settings-export";
import type { AuditEventItem } from "../types/audit";

const auditEvent: AuditEventItem = {
  id: "1",
  occurredAt: "2026-12-21T12:00:00Z",
  actorId: null,
  actorName: "Normal name",
  actorEmail: null,
  actorRole: "governance",
  action: "policy.drafted",
  entityTable: "policies",
  entityId: null,
  entityKey: "consent",
  cohortId: null,
  cohortCode: null,
  cohortName: null,
  reason: "Normal reason",
  policyVersionId: null,
  policyVersionNumber: null,
  requestId: null,
  metadata: {},
};

describe("Audit and settings CSV cells remain data", () => {
  it("neutralizes formula prefixes in every untrusted audit text column", () => {
    const csv = formatAuditEventsAsCSV([
      {
        ...auditEvent,
        actorName: "=1+1",
        actorEmail: "+1+1",
        entityKey: "@SUM(1)",
        cohortCode: "-1+1",
        reason: "  =1+1",
      },
    ]);
    const row = csv.split("\n")[1];
    for (const expected of ["'=1+1", "'+1+1", "'@SUM(1)", "'-1+1", "'  =1+1"]) {
      assert.ok(
        row.split(",").includes(expected),
        `${expected} is exported as data`,
      );
    }
  });
  it("quotes carriage returns and escapes ordinary audit text without mutating history", () => {
    const event = {
      ...auditEvent,
      actorName: 'Name, "quoted"',
      reason: "First\rSecond",
    };
    const csv = formatAuditEventsAsCSV([event]);
    assert.ok(csv.includes('"Name, ""quoted"""'));
    assert.ok(csv.includes('"First\rSecond"'));
    assert.equal(event.reason, "First\rSecond");
    assert.equal(event.actorName, 'Name, "quoted"');
  });
  it("neutralizes system descriptions and names while preserving structured JSON", () => {
    const setting = {
      key: "app.example",
      value: { enabled: true, message: 'Plain, "text"' },
      description: "=1+1",
      updatedBy: null,
      updatedByName: "+1+1",
      updatedAt: "2026-12-21T12:00:00Z",
      revisionCount: 2,
    };
    const csv = formatSystemSettingsAsCSV([setting]);
    assert.ok(csv.includes(",'=1+1,"));
    assert.ok(csv.includes(",'+1+1,2"));
    assert.ok(csv.includes('"{""enabled"":true,'));
    assert.equal(setting.description, "=1+1");
  });
  it("neutralizes tab/carriage-return formula prefixes and preserves null cells", () => {
    const csv = formatAuditEventsAsCSV([
      { ...auditEvent, actorName: "\t=1+1", reason: "\r=1+1" },
    ]);
    assert.ok(csv.includes("'\t=1+1"));
    assert.ok(csv.includes('"\'\r=1+1"'));
    assert.ok(formatSystemSettingsAsCSV([]).startsWith("Key,Description,"));
  });
});
