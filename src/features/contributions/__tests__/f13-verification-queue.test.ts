// The staff verification queue's rules (F13 issue #114).
//
// The queue must group claims by where they stand, require the evidence checks
// the database requires, and mirror the review counts and senior requirement
// that finalize_contribution_claim enforces. Nothing here may invent a policy
// value: the numbers come from the command's own rules.

import {
  QUEUE_BUCKET_LABELS,
  VERIFICATION_QUEUE_STATUSES,
  evidenceCheckStanding,
  nextReviewKinds,
  queueBucket,
  requiredEvidenceChecks,
  requiredReviewsForTier,
  reviewStanding,
  tierNeedsSeniorReview,
  type EvidenceCheckRecord,
  type ReviewRecord,
} from "../types/verification";
import type { Database } from "@/types/database";

type ClaimStatus = Database["public"]["Enums"]["contribution_claim_status"];

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`PASS: ${message}`);
  } else {
    failed++;
    console.error(`FAIL: ${message}`);
  }
}

function testStatusGrouping() {
  const expected: Array<[ClaimStatus, string | null]> = [
    ["submitted", "new"],
    ["evidence_checks", "checking"],
    ["in_review", "reviewing"],
    ["awaiting_signoff", "signoff"],
    ["needs_evidence", "waiting_on_member"],
    ["held", "held"],
    ["approved", null],
    ["declined", null],
    ["tracking", null],
    ["withdrawn", null],
  ];

  for (const [status, bucket] of expected) {
    assert(
      queueBucket(status) === bucket,
      `${status} belongs in ${bucket ?? "no queue bucket"}`,
    );
  }

  assert(
    VERIFICATION_QUEUE_STATUSES.length === 6,
    "the queue covers exactly the six statuses a verifier can act on",
  );
  assert(
    VERIFICATION_QUEUE_STATUSES.every((status) => queueBucket(status) !== null),
    "every queued status has a bucket",
  );
  assert(
    Object.keys(QUEUE_BUCKET_LABELS).length === 6,
    "every bucket has a label",
  );
}

function testEvidenceRequirements() {
  assert(
    requiredEvidenceChecks(1).length === 5,
    "a single-author claim needs the five base checks",
  );
  assert(
    requiredEvidenceChecks(2).includes("attribution"),
    "a coauthored claim also needs the attribution check",
  );

  const partial: EvidenceCheckRecord[] = [
    { checkType: "membership", result: "pass" },
    { checkType: "merge", result: "fail" },
  ];
  const standing = evidenceCheckStanding(partial, 1);

  assert(
    standing.failed.includes("merge"),
    "a failed check is reported as failed, not missing",
  );
  assert(
    standing.missing.includes("repository_eligibility") &&
      standing.missing.includes("authenticity") &&
      standing.missing.includes("duplicate"),
    "checks with no record are reported as outstanding",
  );
  assert(
    !standing.missing.includes("membership"),
    "a passing check is not outstanding",
  );

  // The latest record for a check decides, so a later pass clears an earlier fail.
  const retried: EvidenceCheckRecord[] = [
    { checkType: "merge", result: "pass" },
    { checkType: "merge", result: "fail" },
  ];
  assert(
    evidenceCheckStanding(retried, 1).failed.length === 0,
    "a later pass supersedes an earlier failure for the same check",
  );
}

function testReviewCounts() {
  assert(requiredReviewsForTier("B1") === 1, "B1 needs one review");
  assert(requiredReviewsForTier("B2") === 1, "B2 needs one review");
  assert(requiredReviewsForTier("B3") === 2, "B3 needs two reviews");
  assert(requiredReviewsForTier("B4") === 2, "B4 needs two reviews");
  assert(tierNeedsSeniorReview("B4"), "B4 needs a senior review");
  assert(!tierNeedsSeniorReview("B3"), "B3 does not need a senior review");

  const onePrimary: ReviewRecord[] = [{ reviewKind: "primary", passed: true }];

  assert(
    reviewStanding(onePrimary, "B1").satisfied,
    "a B1 claim is satisfied by one passing review",
  );
  assert(
    !reviewStanding(onePrimary, "B3").satisfied,
    "a B3 claim is not satisfied by one review",
  );

  const twoForB4: ReviewRecord[] = [
    { reviewKind: "primary", passed: true },
    { reviewKind: "independent", passed: true },
  ];
  assert(
    !reviewStanding(twoForB4, "B4").satisfied,
    "a B4 claim still needs a senior review after two passes",
  );
  assert(
    reviewStanding([...twoForB4, { reviewKind: "senior", passed: true }], "B4")
      .satisfied,
    "a B4 claim is satisfied by two passes including a senior review",
  );
  assert(
    !reviewStanding(
      [
        { reviewKind: "primary", passed: false },
        { reviewKind: "independent", passed: true },
      ],
      "B3",
    ).satisfied,
    "a failed review does not count towards the requirement",
  );
}

function testNextReviewKinds() {
  assert(
    nextReviewKinds([], "B1").join(",") === "primary",
    "a fresh B1 claim needs a primary review",
  );
  assert(
    nextReviewKinds([], "B3").join(",") === "primary,independent",
    "a fresh B3 claim needs a primary and an independent review",
  );
  assert(
    nextReviewKinds([], "B4").join(",") === "primary,independent,senior",
    "a fresh B4 claim also needs a senior review",
  );
  assert(
    nextReviewKinds(
      [
        { reviewKind: "primary", passed: true },
        { reviewKind: "independent", passed: true },
      ],
      "B4",
    ).join(",") === "senior",
    "a B4 claim with two passes is only missing the senior review",
  );
}

function main() {
  testStatusGrouping();
  testEvidenceRequirements();
  testReviewCounts();
  testNextReviewKinds();
  testProfileEmbedsAreQualified();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main();

/**
 * The embed of profiles inside contribution_claim_authors has to name its foreign
 * key. The table has two keys to profiles (user_id and verified_by), so an
 * unqualified embed makes PostgREST answer PGRST201 and the whole page fails to
 * load. This is a source-shape check because the fault only appears against a
 * live API, which a unit test cannot reach.
 */
function testProfileEmbedsAreQualified() {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");

  const files = [
    path.join(__dirname, "../queries/get-verification-queue.ts"),
    path.join(__dirname, "../queries/get-verification-claim.ts"),
  ];

  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    assert(
      source.includes("profiles!contribution_claim_authors_user_id_fkey"),
      `${path.basename(file)} names the author foreign key on its profiles embed`,
    );
    assert(
      !/contribution_claim_authors\s*\([^)]*\bprofiles\s*\(/.test(source),
      `${path.basename(file)} has no unqualified profiles embed under authors`,
    );
  }
}
