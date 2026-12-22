/**
 * F25 Portfolio Editor — pure unit tests.
 *
 * Covers the rules the editor must not get wrong: one source per item, the
 * right column per source type, stable ordering, and the promise that nothing
 * in this slice is public.
 *
 * Run: ./node_modules/.bin/jiti src/features/portfolio/__tests__/f25-portfolio-editor.test.ts
 */

import assert from "node:assert/strict";
import {
  PORTFOLIO_SOURCE_LABELS,
  PORTFOLIO_SUMMARY_MAX,
  PORTFOLIO_TITLE_MAX,
  describeSourceType,
  isAlreadyAdded,
  moveItemOrder,
  nextSortOrder,
  portfolioItemSchema,
  portfolioProfileSchema,
  sourceColumnFor,
  summarisePortfolio,
  type PortfolioCandidate,
  type PortfolioItemView,
  type PortfolioSourceType,
} from "../types/portfolio";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

const SOURCE_TYPES: PortfolioSourceType[] = [
  "learning_submission",
  "contribution_award",
  "project",
  "assessment",
];

check("every source type maps to exactly one column", () => {
  const columns = SOURCE_TYPES.map(sourceColumnFor);
  assert.deepEqual(columns, [
    "learning_submission_id",
    "contribution_award_id",
    "project_id",
    "assessment_submission_id",
  ]);
  assert.equal(new Set(columns).size, SOURCE_TYPES.length);
});

check("every source type has a label", () => {
  for (const sourceType of SOURCE_TYPES) {
    assert.ok(PORTFOLIO_SOURCE_LABELS[sourceType].length > 0);
    assert.equal(
      describeSourceType(sourceType),
      PORTFOLIO_SOURCE_LABELS[sourceType],
    );
  }
});

check("item schema accepts one source and rejects an unknown one", () => {
  const uuid = "3f6a0d8e-4a4b-4a1e-9a4c-1f0f3f5a2b11";

  const ok = portfolioItemSchema.safeParse({
    sourceType: "learning_submission",
    sourceId: uuid,
    publicTitle: "Day 12 checkpoint",
  });
  assert.equal(ok.success, true);

  const badType = portfolioItemSchema.safeParse({
    sourceType: "github_pull_request",
    sourceId: uuid,
    publicTitle: "Not a portfolio source",
  });
  assert.equal(badType.success, false);

  const badId = portfolioItemSchema.safeParse({
    sourceType: "project",
    sourceId: "not-a-uuid",
    publicTitle: "Project",
  });
  assert.equal(badId.success, false);
});

check("item schema rejects an empty or oversized title", () => {
  const uuid = "3f6a0d8e-4a4b-4a1e-9a4c-1f0f3f5a2b11";
  const base = { sourceType: "assessment" as const, sourceId: uuid };

  assert.equal(
    portfolioItemSchema.safeParse({ ...base, publicTitle: "   " }).success,
    false,
  );
  assert.equal(
    portfolioItemSchema.safeParse({
      ...base,
      publicTitle: "x".repeat(PORTFOLIO_TITLE_MAX + 1),
    }).success,
    false,
  );
  assert.equal(
    portfolioItemSchema.safeParse({
      ...base,
      publicTitle: "Fine",
      publicSummary: "y".repeat(PORTFOLIO_SUMMARY_MAX + 1),
    }).success,
    false,
  );
});

check("profile schema allows blanks and caps the summary", () => {
  assert.equal(
    portfolioProfileSchema.safeParse({ headline: "", summary: "" }).success,
    true,
  );
  assert.equal(
    portfolioProfileSchema.safeParse({
      summary: "z".repeat(PORTFOLIO_SUMMARY_MAX + 1),
    }).success,
    false,
  );
});

check("new items land at the bottom", () => {
  assert.equal(nextSortOrder([]), 1);
  assert.equal(nextSortOrder([{ sortOrder: 1 }, { sortOrder: 3 }]), 4);
  assert.equal(nextSortOrder([{ sortOrder: 7 }]), 8);
});

check("reorder swaps neighbours and refuses the edges", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

  assert.deepEqual(moveItemOrder(items, "b", "up"), ["b", "a", "c"]);
  assert.deepEqual(moveItemOrder(items, "b", "down"), ["a", "c", "b"]);
  assert.deepEqual(moveItemOrder(items, "a", "up"), ["a", "b", "c"]);
  assert.deepEqual(moveItemOrder(items, "c", "down"), ["a", "b", "c"]);
  assert.deepEqual(moveItemOrder(items, "missing", "up"), ["a", "b", "c"]);
  assert.deepEqual(moveItemOrder([], "a", "down"), []);
});

check("a source already on the portfolio is not offered twice", () => {
  const candidates: PortfolioCandidate[] = [
    {
      sourceType: "learning_submission",
      sourceId: "s1",
      title: "Learning",
      detail: null,
      added: true,
    },
    {
      sourceType: "assessment",
      sourceId: "s1",
      title: "Assessment with the same id",
      detail: null,
      added: false,
    },
  ];

  assert.equal(isAlreadyAdded(candidates, "learning_submission", "s1"), true);
  assert.equal(isAlreadyAdded(candidates, "assessment", "s1"), true);
  assert.equal(isAlreadyAdded(candidates, "project", "s1"), false);
});

check("summary always says the portfolio is private", () => {
  const item = (id: string): PortfolioItemView => ({
    id,
    sourceId: `src-${id}`,
    sourceType: "learning_submission",
    sourceLabel: describeSourceType("learning_submission"),
    sourceTitle: "M01 · day 1",
    publicTitle: "Title",
    publicSummary: null,
    sortOrder: 1,
  });

  assert.match(summarisePortfolio([]), /private/i);
  assert.match(summarisePortfolio([item("a")]), /^1 item/);
  assert.match(summarisePortfolio([item("a")]), /private/i);
  assert.match(summarisePortfolio([item("a"), item("b")]), /^2 items/);
  assert.match(summarisePortfolio([item("a"), item("b")]), /private/i);
});

console.log(`\nF25 portfolio editor: ${passed} checks passed`);
