import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseCSV,
  parseJSON,
  validateAndPreviewImport,
} from "../utils/import-parser";
import { createImportJobSchema } from "../types/imports";

describe("Programme import validation regressions", () => {
  it("preserves multiline quoted records and escaped quotes", () => {
    const rows = parseCSV(
      'day_number,title,notes\r\n1,"Hello, world","Line one\nLine ""two"""\r\n',
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].notes, 'Line one\nLine "two"');
  });
  it("rejects malformed CSV and ambiguous headers", () => {
    for (const value of [
      'day_number,title\n1,"unclosed',
      "a,a\n1,2",
      "A-B,A B\n1,2",
      "a,b\n1,2,3",
      "a,b\n1",
      'a,b\n1,"hi"x',
      'a,b\n1,hi"',
    ])
      assert.throws(() => parseCSV(value));
  });
  it("rejects non-object JSON rows", () => {
    for (const value of ["[null]", "[1]", "[[]]", '["text"]', "{}"])
      assert.throws(() => parseJSON(value));
  });
  it("blocks unsupported types and unknown fields", () => {
    for (const importType of ["missions", "speakers", "budget"] as const) {
      assert.equal(
        createImportJobSchema.safeParse({
          cohortId: "34100000-0000-0000-0000-000000000001",
          importType,
          sourceReference: "test",
          rawContent: "[]",
        }).success,
        false,
      );
      assert.equal(
        validateAndPreviewImport({
          importType,
          rawRows: [{ code: "X" }],
          existingKeys: new Set(),
          contentChecksum: "x",
        }).success,
        false,
      );
    }
    assert.equal(
      validateAndPreviewImport({
        importType: "cohort_days",
        rawRows: [{ day_number: 1, title: "Day one", role: "governance" }],
        existingKeys: new Set(),
        contentChecksum: "x",
      }).success,
      false,
    );
  });
  it("handles blank optional CSV fields without silently coercing them to zero", () => {
    const result = validateAndPreviewImport({
      importType: "cohort_days",
      rawRows: parseCSV(
        "day_number,title,phase_sequence,planned_minutes\n1,Day one,,",
      ),
      existingKeys: new Set(),
      contentChecksum: "x",
    });
    assert.equal(result.success, true);
    assert.equal(result.rows[0].payload.planned_minutes, 120);
    assert.equal(result.rows[0].payload.phase_sequence, undefined);
  });
});
