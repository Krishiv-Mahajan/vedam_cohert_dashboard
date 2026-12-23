import assert from "node:assert/strict";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import { canAccessProjectVerification } from "../project-verification-access";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

function auth(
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

test("denies active student without staff roles", () => {
  assert.equal(
    canAccessProjectVerification(
      auth({
        isStudent: true,
        cohortMemberships: [
          { id: "m1", cohort_id: "c1", status: "active", academic_year: 1 },
        ],
      }),
    ),
    false,
  );
});

test("denies graduated alumni without staff roles", () => {
  assert.equal(
    canAccessProjectVerification(
      auth({
        isStudent: true,
        cohortMemberships: [
          { id: "m1", cohort_id: "c1", status: "graduated", academic_year: 2 },
        ],
      }),
    ),
    false,
  );
});

test("denies unrelated staff roles", () => {
  for (const role of [
    "platform_admin",
    "governance",
    "curriculum_lead",
    "track_lead",
    "mentor",
    "scorer",
    "appeals_panel",
    "event_operations",
    "finance_lead",
    "rewards_custodian",
    "community_publisher",
    "integration_worker",
  ] as const) {
    assert.equal(
      canAccessProjectVerification(
        auth({
          isStaff: true,
          activeRoles: [
            { id: "r1", role, scope_type: "global", scope_id: null },
          ],
        }),
      ),
      false,
      `expected ${role} to be denied`,
    );
  }
});

test("allows technical_lead and verification_lead with global scope", () => {
  for (const role of ["technical_lead", "verification_lead"] as const) {
    assert.equal(
      canAccessProjectVerification(
        auth({
          isStaff: true,
          activeRoles: [
            { id: "r1", role, scope_type: "global", scope_id: null },
          ],
        }),
      ),
      true,
      `expected global ${role} to be allowed`,
    );
  }
});

test("allows technical_lead and verification_lead with cohort, repository, or project scope and id", () => {
  for (const role of ["technical_lead", "verification_lead"] as const) {
    for (const scope_type of ["cohort", "repository", "project"] as const) {
      assert.equal(
        canAccessProjectVerification(
          auth({
            isStaff: true,
            activeRoles: [
              { id: "r1", role, scope_type, scope_id: "scope-uuid" },
            ],
          }),
        ),
        true,
        `expected ${role} (${scope_type}) with scope_id to be allowed`,
      );
    }
  }
});

test("denies scoped technical_lead and verification_lead with missing scope_id", () => {
  for (const role of ["technical_lead", "verification_lead"] as const) {
    for (const scope_type of ["cohort", "repository", "project"] as const) {
      assert.equal(
        canAccessProjectVerification(
          auth({
            isStaff: true,
            activeRoles: [{ id: "r1", role, scope_type, scope_id: null }],
          }),
        ),
        false,
        `expected ${role} (${scope_type}) without scope_id to be denied`,
      );
    }
  }
});

test("denies unsupported track, cohort_track, and pod scopes", () => {
  for (const role of ["technical_lead", "verification_lead"] as const) {
    for (const scope_type of ["track", "cohort_track", "pod"] as const) {
      assert.equal(
        canAccessProjectVerification(
          auth({
            isStaff: true,
            activeRoles: [
              { id: "r1", role, scope_type, scope_id: "scope-uuid" },
            ],
          }),
        ),
        false,
        `expected ${role} (${scope_type}) to be denied`,
      );
    }
  }
});

test("allows multi-role student holding an active verification panel grant", () => {
  assert.equal(
    canAccessProjectVerification(
      auth({
        isStudent: true,
        isStaff: true,
        cohortMemberships: [
          { id: "m1", cohort_id: "c1", status: "active", academic_year: 1 },
        ],
        activeRoles: [
          {
            id: "r1",
            role: "verification_lead",
            scope_type: "cohort",
            scope_id: "c1",
          },
        ],
      }),
    ),
    true,
  );
});

test("fails closed when authorization lookup returns an error", () => {
  assert.equal(
    canAccessProjectVerification(
      auth({
        isStaff: true,
        activeRoles: [
          {
            id: "r1",
            role: "technical_lead",
            scope_type: "global",
            scope_id: null,
          },
        ],
        error: "Authorization could not be verified.",
      }),
    ),
    false,
  );
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
