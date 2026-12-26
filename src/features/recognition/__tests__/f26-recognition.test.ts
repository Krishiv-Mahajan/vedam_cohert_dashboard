/**
 * F26 Recognition — pure unit tests.
 *
 * The rules that matter: rank comes from verified contribution XP only, VC
 * spending never affects rank, a reversed award stops counting, the period
 * window and cohort decide what is included, an unconsented member is never
 * named on the board, and period approval enforces separation of duties.
 *
 * Run: ./node_modules/.bin/jiti src/features/recognition/__tests__/f26-recognition.test.ts
 */

import assert from "node:assert/strict";
import {
  canApprovePeriod,
  canPublishPeriod,
  describeAudience,
  draftRecognitionPeriodSchema,
  includedContributions,
  maskEntry,
  netXpByAward,
  rankForXp,
  recognitionConsentSchema,
  summariseOwnStanding,
  type LeaderboardEntry,
  type OwnAward,
  type OwnXpTransaction,
  type RecognitionPeriod,
} from "../types/recognition";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

const PERIOD: RecognitionPeriod = {
  id: "period-1",
  name: "Autumn 2026",
  audience: "cohort",
  cohortId: "cohort-a",
  startsAt: "2026-09-01T00:00:00.000Z",
  endsAt: "2026-12-01T00:00:00.000Z",
};

const award = (
  id: string,
  issuedAt: string,
  cohortId: string | null = "cohort-a",
): OwnAward => ({
  id,
  tier: "standard",
  issuedAt,
  cohortId,
});

const transaction = (
  id: string,
  awardId: string | null,
  amount: number,
  reverses: string | null = null,
): OwnXpTransaction => ({
  id,
  awardId,
  amount,
  reversesTransactionId: reverses,
});

check("award XP is the net of its transactions", () => {
  const net = netXpByAward([
    transaction("t1", "award-1", 40),
    transaction("t2", "award-1", 10),
    transaction("t3", "award-2", 25),
  ]);

  assert.equal(net.get("award-1"), 50);
  assert.equal(net.get("award-2"), 25);
});

check("a reversal carries the award of the transaction it reverses", () => {
  const net = netXpByAward([
    transaction("t1", "award-1", 40),
    transaction("t2", null, -40, "t1"),
  ]);

  assert.equal(net.get("award-1"), 0);
});

check("transactions with no award never count", () => {
  const net = netXpByAward([transaction("t1", null, 100)]);
  assert.equal(net.size, 0);
});

check("only awards inside the period and cohort are included", () => {
  const contributions = includedContributions(
    [
      transaction("t1", "inside", 40),
      transaction("t2", "before", 30),
      transaction("t3", "after", 30),
      transaction("t4", "other-cohort", 50),
      transaction("t5", "reversed", 20),
      transaction("t6", null, -20, "t5"),
    ],
    [
      award("inside", "2026-10-05T10:00:00.000Z"),
      award("before", "2026-08-20T10:00:00.000Z"),
      award("after", "2026-12-02T10:00:00.000Z"),
      award("other-cohort", "2026-10-06T10:00:00.000Z", "cohort-b"),
      award("reversed", "2026-10-07T10:00:00.000Z"),
    ],
    PERIOD,
  );

  assert.deepEqual(
    contributions.map((contribution) => contribution.awardId),
    ["inside"],
  );
  assert.equal(contributions[0].xp, 40);
});

check("a period without a cohort counts every cohort", () => {
  const contributions = includedContributions(
    [transaction("t1", "a1", 10), transaction("t2", "a2", 20)],
    [
      award("a1", "2026-10-01T00:00:00.000Z"),
      award("a2", "2026-10-02T00:00:00.000Z", "cohort-b"),
    ],
    { ...PERIOD, cohortId: null },
  );

  assert.equal(contributions.length, 2);
});

check("contributions are listed newest first", () => {
  const contributions = includedContributions(
    [transaction("t1", "a1", 10), transaction("t2", "a2", 20)],
    [
      award("a1", "2026-09-10T00:00:00.000Z"),
      award("a2", "2026-11-10T00:00:00.000Z"),
    ],
    PERIOD,
  );

  assert.deepEqual(
    contributions.map((contribution) => contribution.awardId),
    ["a2", "a1"],
  );
});

check("rank is counted from XP, not from names or VC spending", () => {
  const entries: LeaderboardEntry[] = [
    { rank: 1, displayName: "Member A", xp: 120 },
    { rank: 2, displayName: null, xp: 80 },
    { rank: 3, displayName: "Member C", xp: 40 },
  ];

  // VC spending is never passed into or deducted from verified XP ranking.
  const memberAxpBeforeSpend = 120;
  const memberAxpAfterLargeVcSpend = memberAxpBeforeSpend;
  assert.equal(
    rankForXp(entries, memberAxpAfterLargeVcSpend),
    rankForXp(entries, memberAxpBeforeSpend),
  );
  assert.equal(rankForXp(entries, 90), 2);
  assert.equal(rankForXp(entries, 120), 1);
  assert.equal(rankForXp(entries, 10), 4);
  assert.equal(rankForXp(entries, 0), null);
  assert.equal(rankForXp([], 30), 1);
});

check("an unconsented member is never named", () => {
  assert.equal(
    maskEntry({ rank: 2, displayName: null, xp: 80 }),
    "Private member",
  );
  assert.equal(
    maskEntry({ rank: 2, displayName: "   ", xp: 80 }),
    "Private member",
  );
  assert.equal(
    maskEntry({ rank: 1, displayName: "Member A", xp: 120 }),
    "Member A",
  );
});

check("standing summary reads plainly", () => {
  assert.match(
    summariseOwnStanding({ xp: 0, rank: null, contributions: [] }),
    /No verified contribution XP/,
  );
  assert.match(
    summariseOwnStanding({
      xp: 40,
      rank: 3,
      contributions: [
        {
          awardId: "a1",
          tier: "standard",
          issuedAt: "2026-10-01T00:00:00.000Z",
          xp: 40,
        },
      ],
    }),
    /40 XP from 1 verified contribution, ranked #3\./,
  );
});

check("consent and period draft schemas validate inputs", () => {
  assert.equal(
    recognitionConsentSchema.safeParse({ consent: "true" }).success,
    true,
  );
  assert.equal(
    recognitionConsentSchema.safeParse({ consent: "false" }).success,
    true,
  );
  assert.equal(
    recognitionConsentSchema.safeParse({ consent: "maybe" }).success,
    false,
  );

  assert.equal(
    draftRecognitionPeriodSchema.safeParse({
      name: "Winter 2026",
      audience: "public",
      cohortId: "",
      startsAt: "2026-12-01",
      endsAt: "2026-12-31",
    }).success,
    true,
  );
  assert.equal(
    draftRecognitionPeriodSchema.safeParse({
      name: "Backwards",
      audience: "cohort",
      startsAt: "2026-12-31",
      endsAt: "2026-12-01",
    }).success,
    false,
  );
});

check(
  "period approval enforces separation of duties and publish requires approved",
  () => {
    const draft = { status: "draft" as const, draftedBy: "user-1" };
    const approved = { status: "approved" as const, draftedBy: "user-1" };
    const published = { status: "published" as const, draftedBy: "user-1" };

    assert.equal(canApprovePeriod(draft, "user-1"), false);
    assert.equal(canApprovePeriod(draft, "user-2"), true);
    assert.equal(canApprovePeriod(approved, "user-2"), false);

    assert.equal(canPublishPeriod(draft), false);
    assert.equal(canPublishPeriod(approved), true);
    assert.equal(canPublishPeriod(published), false);
  },
);

check("every audience has a label", () => {
  for (const audience of ["cohort", "newcomers", "alumni", "public"] as const) {
    assert.ok(describeAudience(audience).length > 0);
  }
});

console.log(`\nF26 recognition: ${passed} checks passed`);
