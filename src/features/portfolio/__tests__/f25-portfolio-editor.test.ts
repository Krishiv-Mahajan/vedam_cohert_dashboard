/**
 * F25 Portfolio Editor — pure unit tests.
 *
 * Covers the rules the editor must not get wrong: one source per item, the
 * right column per source type, stable ordering, strict allow-listed public
 * field preview, item-level consent & withdrawal schemas, and accurate
 * private/pending/published summaries.
 *
 * Run: ./node_modules/.bin/jiti src/features/portfolio/__tests__/f25-portfolio-editor.test.ts
 */

import assert from "node:assert/strict";
import {
  PORTFOLIO_SOURCE_LABELS,
  PORTFOLIO_SUMMARY_MAX,
  PORTFOLIO_TITLE_MAX,
  buildPublicPortfolioPreview,
  describeSourceType,
  isAlreadyAdded,
  isPublicationActive,
  moveItemOrder,
  nextSortOrder,
  portfolioConsentSchema,
  portfolioItemSchema,
  portfolioProfileSchema,
  sourceColumnFor,
  summarisePortfolio,
  withdrawPortfolioConsentSchema,
  type PortfolioCandidate,
  type PortfolioItemView,
  type PortfolioSourceType,
  type PublicationStatus,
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

const makeItem = (
  id: string,
  status?: PublicationStatus,
): PortfolioItemView => ({
  id,
  sourceId: `src-${id}`,
  sourceType: "learning_submission",
  sourceLabel: describeSourceType("learning_submission"),
  sourceTitle: "M01 · day 1",
  publicTitle: "Title",
  publicSummary: "Summary",
  sortOrder: 1,
  publication: status
    ? {
        id: `pub-${id}`,
        status,
        consentedAt: "2026-12-26T00:00:00.000Z",
        publishedAt: status === "published" ? "2026-12-26T01:00:00.000Z" : null,
        endedAt:
          status === "withdrawn" ||
          status === "removed" ||
          status === "rejected"
            ? "2026-12-26T02:00:00.000Z"
            : null,
        endReason: null,
      }
    : null,
});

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

check("profile schema validates display name, slug, and summary", () => {
  assert.equal(
    portfolioProfileSchema.safeParse({
      publicDisplayName: "",
      publicSlug: "",
      headline: "",
      summary: "",
    }).success,
    true,
  );
  assert.equal(
    portfolioProfileSchema.safeParse({
      publicDisplayName: "Dev Jaiswal",
      publicSlug: "dev-jaiswal-26",
    }).success,
    true,
  );
  assert.equal(
    portfolioProfileSchema.safeParse({ publicSlug: "Bad Slug!" }).success,
    false,
  );
  assert.equal(
    portfolioProfileSchema.safeParse({ publicSlug: "ab" }).success,
    false,
  );
  assert.equal(
    portfolioProfileSchema.safeParse({
      summary: "z".repeat(PORTFOLIO_SUMMARY_MAX + 1),
    }).success,
    false,
  );
});

check("consent and withdrawal schemas enforce required fields", () => {
  const uuid = "3f6a0d8e-4a4b-4a1e-9a4c-1f0f3f5a2b11";

  assert.equal(
    portfolioConsentSchema.safeParse({ itemId: uuid, consentConfirmed: "on" })
      .success,
    true,
  );
  assert.equal(
    portfolioConsentSchema.safeParse({ itemId: uuid, consentConfirmed: "" })
      .success,
    false,
  );
  assert.equal(
    withdrawPortfolioConsentSchema.safeParse({
      publicationId: uuid,
      reason: "Taking this down",
    }).success,
    true,
  );
  assert.equal(
    withdrawPortfolioConsentSchema.safeParse({
      publicationId: "not-a-uuid",
    }).success,
    false,
  );
});

check("public field preview exposes only allow-listed fields", () => {
  const dirtyInput = {
    sourceLabel: "Contribution",
    publicTitle: "Merged cache fix",
    publicSummary: "Reduced duplicate fetches on the public page.",
    privateEvidenceUrl: "https://private.example/evidence",
    reviewerNotes: "internal note",
    email: "student@example.com",
    walletBalance: 999,
    supportCaseId: "case-123",
    rubricScore: "B4",
  };

  const preview = buildPublicPortfolioPreview(
    {
      publicDisplayName: "Dev Jaiswal",
      publicSlug: "dev-jaiswal",
      headline: "Systems builder",
      summary: "Cohort 2026",
    },
    dirtyInput,
  );

  assert.deepEqual(Object.keys(preview).sort(), [
    "displayName",
    "headline",
    "publicSummary",
    "publicTitle",
    "slug",
    "sourceLabel",
    "summary",
  ]);
  assert.equal(preview.displayName, "Dev Jaiswal");
  assert.equal(preview.publicTitle, "Merged cache fix");

  const anonymousPreview = buildPublicPortfolioPreview(null, {
    sourceLabel: "Project",
    publicTitle: "CLI tool",
    publicSummary: null,
  });
  assert.equal(anonymousPreview.displayName, "Anonymous Builder");
  assert.equal(anonymousPreview.publicSummary, null);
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

check("isPublicationActive matches pending_approval and published only", () => {
  assert.equal(isPublicationActive(null), false);
  assert.equal(isPublicationActive({ status: "pending_approval" }), true);
  assert.equal(isPublicationActive({ status: "published" }), true);
  assert.equal(isPublicationActive({ status: "withdrawn" }), false);
  assert.equal(isPublicationActive({ status: "removed" }), false);
  assert.equal(isPublicationActive({ status: "rejected" }), false);
});

check(
  "summary accurately reflects private, pending, and published items",
  () => {
    assert.match(summarisePortfolio([]), /private/i);
    assert.match(summarisePortfolio([makeItem("a")]), /^1 item, private/);
    assert.match(
      summarisePortfolio([makeItem("a"), makeItem("b")]),
      /^2 items, private/,
    );
    assert.equal(
      summarisePortfolio([makeItem("a", "published"), makeItem("b")]),
      "2 items: 1 published, 1 private.",
    );
    assert.equal(
      summarisePortfolio([
        makeItem("a", "pending_approval"),
        makeItem("b", "withdrawn"),
      ]),
      "2 items: 1 pending review, 1 private.",
    );
  },
);

console.log(`\nF25 portfolio editor: ${passed} checks passed`);
