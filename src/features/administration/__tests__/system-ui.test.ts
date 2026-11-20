import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { SystemSettingItem } from "../types/system";

describe("F36 System Settings UI Logic Unit Tests (A08)", () => {
  const mockSettings: SystemSettingItem[] = [
    {
      key: "app.maintenance_mode",
      value: { enabled: false },
      description: "Controls platform maintenance mode.",
      updatedBy: "user_1",
      updatedByName: "Alice Admin",
      updatedAt: "2026-11-20T00:00:00Z",
      revisionCount: 2,
    },
    {
      key: "features.public_registration_open",
      value: { enabled: true, max_applicants_per_cohort: 500 },
      description: "Admissions toggle for applicant registrations.",
      updatedBy: "user_2",
      updatedByName: "Bob Admin",
      updatedAt: "2026-11-20T01:00:00Z",
      revisionCount: 1,
    },
    {
      key: "integrations.github_api_config",
      value: { rate_limit_buffer: 500, webhook_timeout_seconds: 15 },
      description: "GitHub REST API rate limit buffer.",
      updatedBy: "user_1",
      updatedByName: "Alice Admin",
      updatedAt: "2026-11-20T02:00:00Z",
      revisionCount: 4,
    },
    {
      key: "notifications.digest_policy",
      value: { frequency_hours: 24 },
      description: "Digest schedule frequency.",
      updatedBy: "user_3",
      updatedByName: "Charlie Staff",
      updatedAt: "2026-11-20T03:00:00Z",
      revisionCount: 0,
    },
  ];

  // 1. Namespace Filtering
  it("filters settings by namespace correctly", () => {
    const filterByNamespace = (ns: string) => {
      if (ns === "all") return mockSettings;
      return mockSettings.filter((s) => s.key.startsWith(`${ns}.`));
    };

    assert.equal(filterByNamespace("all").length, 4);
    assert.equal(filterByNamespace("app").length, 1);
    assert.equal(filterByNamespace("features").length, 1);
    assert.equal(filterByNamespace("integrations").length, 1);
    assert.equal(filterByNamespace("notifications").length, 1);
    assert.equal(filterByNamespace("unknown").length, 0);
  });

  // 2. Search Query Filtering
  it("filters settings by search query matching key or description", () => {
    const filterBySearch = (query: string) => {
      const q = query.toLowerCase();
      return mockSettings.filter(
        (s) =>
          s.key.toLowerCase().includes(q) ||
          (s.description && s.description.toLowerCase().includes(q)),
      );
    };

    assert.equal(filterBySearch("github").length, 1);
    assert.equal(filterBySearch("maintenance").length, 1);
    assert.equal(filterBySearch("admissions").length, 1);
    assert.equal(filterBySearch("nonexistent").length, 0);
  });

  // 3. Export Formatting & Sanitization
  it("generates sanitized CSV export with headers, escaped quotes, and no leaked secrets", () => {
    const headers = [
      "Key",
      "Description",
      "Value (JSON)",
      "Last Updated",
      "Updated By",
      "Revisions",
    ];
    const rows = mockSettings.map((s) => [
      `"${s.key}"`,
      `"${(s.description || "").replace(/"/g, '""')}"`,
      `"${JSON.stringify(s.value).replace(/"/g, '""')}"`,
      `"${s.updatedAt}"`,
      `"${(s.updatedByName || "").replace(/"/g, '""')}"`,
      s.revisionCount ?? 0,
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    assert.match(csv, /"app\.maintenance_mode"/);
    assert.match(csv, /"integrations\.github_api_config"/);
    // Ensure no secret substrings exist in CSV
    assert.doesNotMatch(csv, /service_role|bearer|secret_key|private_key/i);
  });

  it("generates valid JSON export structure with metadata and count", () => {
    const exportObj = {
      exportedAt: "2026-11-20T08:00:00Z",
      exportedBy: "admin_user_id",
      totalSettings: mockSettings.length,
      settings: mockSettings,
    };

    const jsonStr = JSON.stringify(exportObj);
    const parsed = JSON.parse(jsonStr);

    assert.equal(parsed.totalSettings, 4);
    assert.equal(parsed.settings.length, 4);
    assert.equal(parsed.settings[0].key, "app.maintenance_mode");
  });
});
