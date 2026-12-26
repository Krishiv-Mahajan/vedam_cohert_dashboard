/**
 * Issue #300 — Track filter & untracked issue badge unit tests.
 *
 * Run: ./node_modules/.bin/jiti src/features/contributions/__tests__/f11-track-filter.test.ts
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ISSUE_TRACK_UNTRACKED,
  getIssueTrackBadgeLabel,
  matchesTrackFilter,
} from "../types/issues";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

const repoRoot = process.cwd();

check("all filter matches both tracked and untracked issues", () => {
  assert.equal(matchesTrackFilter(null, "all"), true);
  assert.equal(matchesTrackFilter("track-1", "all"), true);
});

check("untracked filter matches only null trackId", () => {
  assert.equal(matchesTrackFilter(null, ISSUE_TRACK_UNTRACKED), true);
  assert.equal(matchesTrackFilter("track-1", ISSUE_TRACK_UNTRACKED), false);
});

check("specific track filter matches only that trackId", () => {
  assert.equal(matchesTrackFilter("track-1", "track-1"), true);
  assert.equal(matchesTrackFilter("track-2", "track-1"), false);
  assert.equal(matchesTrackFilter(null, "track-1"), false);
});

check("track badge label falls back to General (no track)", () => {
  assert.equal(
    getIssueTrackBadgeLabel("Systems and DevOps"),
    "Systems and DevOps",
  );
  assert.equal(getIssueTrackBadgeLabel(null), "General (no track)");
  assert.equal(getIssueTrackBadgeLabel("   "), "General (no track)");
});

check(
  "Issue Bank UI includes General / Untracked option and always renders badge",
  () => {
    const source = fs.readFileSync(
      path.join(
        repoRoot,
        "src/features/contributions/components/issue-bank-workspace.tsx",
      ),
      "utf8",
    );
    assert.match(source, /General \/ Untracked/);
    assert.match(source, /getIssueTrackBadgeLabel\(issue\.trackName\)/);
  },
);

check(
  "Curator form explicitly allows General / No specific track for global curators",
  () => {
    const source = fs.readFileSync(
      path.join(
        repoRoot,
        "src/features/contributions/components/curated-issue-form-dialog.tsx",
      ),
      "utf8",
    );
    assert.match(source, /General \/ No specific track/);
  },
);

console.log(`\nIssue #300 track filter: ${passed} checks passed`);
