/**
 * Issue #299 — Claims wording & Issue Bank deep-link filter tests.
 *
 * Confirms contribution_claims and issue_claims remain separate while the UI
 * clearly labels pull request claims and links directly to active Issue Bank
 * claims.
 *
 * Run: ./node_modules/.bin/jiti src/features/contributions/__tests__/f12-claims-wording.test.ts
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseIssueStatusFilter } from "../types/issues";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

const repoRoot = process.cwd();

check("parseIssueStatusFilter defaults to open_available", () => {
  assert.equal(parseIssueStatusFilter(undefined), "open_available");
  assert.equal(parseIssueStatusFilter(""), "open_available");
  assert.equal(parseIssueStatusFilter("invalid"), "open_available");
});

check(
  "parseIssueStatusFilter accepts valid values and first array item",
  () => {
    assert.equal(parseIssueStatusFilter("my_claims"), "my_claims");
    assert.equal(parseIssueStatusFilter("all"), "all");
    assert.equal(
      parseIssueStatusFilter("stale_reclaimable"),
      "stale_reclaimable",
    );
    assert.equal(parseIssueStatusFilter("closed_or_stale"), "closed_or_stale");
    assert.equal(parseIssueStatusFilter(["my_claims", "all"]), "my_claims");
    assert.equal(
      parseIssueStatusFilter(["bogus", "my_claims"]),
      "open_available",
    );
  },
);

check("getMyClaims remains scoped to contribution_claims", () => {
  const source = fs.readFileSync(
    path.join(repoRoot, "src/features/contributions/queries/get-my-claims.ts"),
    "utf8",
  );
  assert.match(source, /\.from\("contribution_claims"\)/);
  assert.doesNotMatch(source, /\.from\("issue_claims"\)/);
});

check(
  "/app/contributions labels pull request claims and links to Issue Bank",
  () => {
    const source = fs.readFileSync(
      path.join(repoRoot, "src/app/(dashboard)/app/contributions/page.tsx"),
      "utf8",
    );
    assert.match(source, /Pull Request Claims/);
    assert.match(source, /No pull request claims filed yet/);
    assert.match(source, /\/app\/issues\?status=my_claims/);
    assert.match(source, /My Issue Bank claims/);
    assert.doesNotMatch(source, /My active Issue Bank claims/);
    assert.doesNotMatch(source, /Active Issue Bank work-intent claims/);
  },
);

check(
  "/welcome labels eligible PR claims and links to Issue Bank claims",
  () => {
    const source = fs.readFileSync(
      path.join(repoRoot, "src/app/(dashboard)/welcome/page.tsx"),
      "utf8",
    );
    assert.match(source, /Eligible PR claims/);
    assert.match(source, /Open eligible PR claims/);
    assert.match(source, /summarizeClaimCounts\(claims\)/);
    assert.match(source, /\{totalClaims\}/);
    assert.match(source, /\/app\/issues\?status=my_claims/);
    assert.match(source, /View my claims/);
    assert.doesNotMatch(source, />Open claims</);
    assert.doesNotMatch(source, /View active claims/);
  },
);

check(
  "Issue Bank my_claims filter includes active and completed claims with matching label",
  () => {
    const source = fs.readFileSync(
      path.join(
        repoRoot,
        "src/features/contributions/components/issue-bank-workspace.tsx",
      ),
      "utf8",
    );
    assert.match(source, /issue\.claimState !== "active_mine"/);
    assert.match(source, /issue\.claimState !== "completed_mine"/);
    assert.match(source, /My claims \(active &amp; completed\)/);
    assert.doesNotMatch(source, />My active claims</);
  },
);

console.log(`\nIssue #299 claims wording: ${passed} checks passed`);
