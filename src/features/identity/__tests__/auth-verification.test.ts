import {
  getUserAuthorization,
  PERMITTED_STAFF_ROLES,
} from "../queries/get-user-authorization";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

// Mock Supabase client generator for testing authorization logic
function createMockSupabaseClient(config: {
  memberships?: {
    data: Record<string, unknown>[] | null;
    error: { message: string } | null;
  };
  roles?: {
    data: Record<string, unknown>[] | null;
    error: { message: string } | null;
  };
}): SupabaseClient<Database> {
  return {
    from: (table: string) => {
      if (table === "cohort_memberships") {
        return {
          select: () => ({
            eq: () => ({
              in: () =>
                Promise.resolve(
                  config.memberships || { data: [], error: null },
                ),
            }),
          }),
        };
      }
      if (table === "role_grants") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                lte: () =>
                  Promise.resolve(config.roles || { data: [], error: null }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
}

async function runTests() {
  console.log("=== STARTING AUTH & AUTHORIZATION TEST SUITE ===\n");
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, details?: string) {
    if (condition) {
      console.log(`✓ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`✗ FAIL: ${testName} - ${details || ""}`);
      failed++;
    }
  }

  // Test 1: Authorized Student Login (Active Cohort Membership)
  {
    const client = createMockSupabaseClient({
      memberships: {
        data: [
          {
            id: "mem-1",
            cohort_id: "cohort-1",
            status: "active",
            academic_year: 1,
          },
        ],
        error: null,
      },
      roles: { data: [], error: null },
    });

    const res = await getUserAuthorization(client, "user-student-1");
    assert(
      res.isAuthorized === true &&
        res.isStudent === true &&
        res.isStaff === false,
      "Test 1: Authorized student with active cohort membership",
      JSON.stringify(res),
    );
  }

  // Test 2: Authorized Student Login (Graduated Cohort Membership)
  {
    const client = createMockSupabaseClient({
      memberships: {
        data: [
          {
            id: "mem-2",
            cohort_id: "cohort-1",
            status: "graduated",
            academic_year: 2,
          },
        ],
        error: null,
      },
      roles: { data: [], error: null },
    });

    const res = await getUserAuthorization(client, "user-student-2");
    assert(
      res.isAuthorized === true && res.isStudent === true,
      "Test 2: Authorized student with graduated cohort membership",
    );
  }

  // Test 3: Authorized Staff Login (Active Curriculum Lead)
  {
    const client = createMockSupabaseClient({
      memberships: { data: [], error: null },
      roles: {
        data: [
          {
            id: "role-1",
            role: "curriculum_lead",
            scope_type: "cohort",
            scope_id: "cohort-1",
            valid_from: "2026-01-01T00:00:00Z",
            valid_until: null,
            status: "active",
          },
        ],
        error: null,
      },
    });

    const res = await getUserAuthorization(client, "user-staff-1");
    assert(
      res.isAuthorized === true &&
        res.isStaff === true &&
        res.isStudent === false,
      "Test 3: Authorized staff with active curriculum_lead role",
      JSON.stringify(res),
    );
  }

  // Test 4: Unauthorized User (Neither student nor staff)
  {
    const client = createMockSupabaseClient({
      memberships: { data: [], error: null },
      roles: { data: [], error: null },
    });

    const res = await getUserAuthorization(client, "user-unauthorized");
    assert(
      res.isAuthorized === false &&
        res.isStudent === false &&
        res.isStaff === false,
      "Test 4: Unauthorized user with no memberships or roles",
    );
  }

  // Test 5: Unauthorized Role (integration_worker service account must be excluded)
  {
    const client = createMockSupabaseClient({
      memberships: { data: [], error: null },
      roles: {
        data: [
          {
            id: "role-svc",
            role: "integration_worker",
            scope_type: "global",
            scope_id: null,
            valid_from: "2026-01-01T00:00:00Z",
            valid_until: null,
            status: "active",
          },
        ],
        error: null,
      },
    });

    const res = await getUserAuthorization(client, "user-service");
    assert(
      res.isAuthorized === false && res.isStaff === false,
      "Test 5: Machine role (integration_worker) denied access as human staff",
    );
  }

  // Test 6: Expired Role Grant Fails Authorization
  {
    const client = createMockSupabaseClient({
      memberships: { data: [], error: null },
      roles: {
        data: [
          {
            id: "role-expired",
            role: "mentor",
            scope_type: "pod",
            scope_id: "pod-1",
            valid_from: "2025-01-01T00:00:00Z",
            valid_until: "2025-06-01T00:00:00Z", // Past date
            status: "active",
          },
        ],
        error: null,
      },
    });

    const res = await getUserAuthorization(client, "user-expired-mentor");
    assert(
      res.isAuthorized === false,
      "Test 6: Expired role grant is rejected",
    );
  }

  // Test 7: Multiple Memberships and Role Grants Handled Safely
  {
    const client = createMockSupabaseClient({
      memberships: {
        data: [
          {
            id: "mem-1",
            cohort_id: "cohort-1",
            status: "graduated",
            academic_year: 1,
          },
          {
            id: "mem-2",
            cohort_id: "cohort-2",
            status: "active",
            academic_year: 2,
          },
        ],
        error: null,
      },
      roles: {
        data: [
          {
            id: "role-1",
            role: "track_lead",
            scope_type: "track",
            scope_id: "track-1",
            valid_from: "2026-01-01T00:00:00Z",
            valid_until: null,
            status: "active",
          },
          {
            id: "role-2",
            role: "scorer",
            scope_type: "global",
            scope_id: null,
            valid_from: "2026-01-01T00:00:00Z",
            valid_until: null,
            status: "active",
          },
        ],
        error: null,
      },
    });

    const res = await getUserAuthorization(client, "user-multi");
    assert(
      res.isAuthorized === true &&
        res.isStudent === true &&
        res.isStaff === true &&
        res.cohortMemberships.length === 2 &&
        res.activeRoles.length === 2,
      "Test 7: Multiple memberships and roles handled without crashing or single-row errors",
    );
  }

  // Test 8: Database Query Error Distinguished from Genuine Lack of Authorization
  {
    const client = createMockSupabaseClient({
      memberships: { data: null, error: { message: "connection timeout" } },
      roles: { data: [], error: null },
    });

    const res = await getUserAuthorization(client, "user-error");
    assert(
      res.isAuthorized === false &&
        res.error !== undefined &&
        res.error.includes("connection timeout"),
      "Test 8: Database query error accurately captured and distinguished",
      res.error,
    );
  }

  // Test 9: Permitted Roles Completeness
  {
    assert(
      PERMITTED_STAFF_ROLES.length === 13 &&
        !(PERMITTED_STAFF_ROLES as readonly string[]).includes(
          "integration_worker",
        ),
      "Test 9: Permitted staff roles list contains all 13 human roles and excludes integration_worker",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
