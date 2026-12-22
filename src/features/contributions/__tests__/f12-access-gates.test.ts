import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import {
  canAccessIssueBank,
  canAccessMyContributions,
  canClaimIssues,
  isActivelyEnrolled,
  isIssueCurator,
} from "../types/access";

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

function authorization(
  overrides: Partial<UserAuthorizationResult> = {},
): UserAuthorizationResult {
  return {
    isAuthorized: true,
    isStudent: false,
    isStaff: false,
    cohortMemberships: [],
    activeRoles: [],
    ...overrides,
  };
}

const enrolled = authorization({
  isStudent: true,
  cohortMemberships: [
    { id: "m1", cohort_id: "c1", status: "active", academic_year: 1 },
  ],
});

const graduated = authorization({
  isStudent: true,
  cohortMemberships: [
    { id: "m1", cohort_id: "c1", status: "graduated", academic_year: 2 },
  ],
});

const curator = authorization({
  isStaff: true,
  activeRoles: [
    {
      id: "r1",
      role: "track_lead",
      scope_type: "track",
      scope_id: "t1",
    },
  ],
});

const unrelatedStaff = authorization({
  isStaff: true,
  activeRoles: [
    {
      id: "r2",
      role: "finance_lead",
      scope_type: "global",
      scope_id: null,
    },
  ],
});

const refused = authorization({ isAuthorized: false, isStudent: true });

function main() {
  assert(
    isActivelyEnrolled(enrolled),
    "an active membership counts as enrolment",
  );
  assert(
    !isActivelyEnrolled(graduated),
    "a graduated membership does not count as active enrolment",
  );
  assert(
    !isActivelyEnrolled(curator),
    "a curator is not enrolled by being a curator",
  );

  assert(
    canAccessMyContributions(enrolled),
    "My Contributions opens for an enrolled student",
  );
  assert(
    !canAccessMyContributions(curator) &&
      !canAccessMyContributions(unrelatedStaff),
    "My Contributions stays closed to staff without enrolment",
  );
  assert(
    !canAccessMyContributions(graduated),
    "My Contributions closes when the membership is no longer active",
  );

  assert(
    canAccessIssueBank(enrolled),
    "the Issue Bank opens for an enrolled student",
  );
  assert(
    canAccessIssueBank(curator),
    "the Issue Bank opens for an issue curator",
  );
  assert(
    !canAccessIssueBank(unrelatedStaff),
    "the Issue Bank stays closed to staff with no curator role and no enrolment",
  );
  assert(
    !canAccessIssueBank(refused),
    "an unverified caller gets nothing, whatever the memberships say",
  );

  assert(canClaimIssues(enrolled), "an enrolled student can claim");
  assert(
    !canClaimIssues(curator),
    "a curator without enrolment can browse but cannot claim",
  );

  console.log(
    `\n=== ACCESS GATE TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
  );
  if (failed > 0) {
    process.exit(1);
  }
}

main();
