import assert from "node:assert/strict";
import { resolveShowcaseLeaderboardEmptyState } from "../types";

const noPeriod = resolveShowcaseLeaderboardEmptyState(null);
assert.equal(noPeriod.heading, "No recognition period published yet");
assert.ok(
  !noPeriod.heading.includes("Recognition Period in Progress"),
  "must not claim a recognition period is in progress when none exists",
);

const blankPeriod = resolveShowcaseLeaderboardEmptyState("   ");
assert.equal(blankPeriod.heading, "No recognition period published yet");

const activePeriod = resolveShowcaseLeaderboardEmptyState("Cohort 1 — Month 1");
assert.equal(
  activePeriod.heading,
  "No public entries for Cohort 1 — Month 1 yet",
);
assert.ok(
  activePeriod.description.includes("public recognition consent"),
  "published period empty state explains opt-in consent",
);

console.log("PASS: showcase recognition empty state tests (3/3)");
