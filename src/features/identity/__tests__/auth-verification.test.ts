import {
  getUserAuthorization,
  PERMITTED_STAFF_ROLES,
} from "../queries/get-user-authorization";
import {
  sanitizeRedirectPath,
  isAdmissionsRoute,
  determineCallbackRedirect,
  isProtectedPath,
  PROTECTED_ROUTE_PREFIXES,
} from "../utils/redirect";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

// Mock Supabase client generator for testing authorization logic
function createMockSupabaseClient(config: {
  memberships?: {
    data: Record<string, unknown>[] | null;
    error: {
      message: string;
      code?: string;
      details?: string;
      hint?: string;
    } | null;
  };
  roles?: {
    data: Record<string, unknown>[] | null;
    error: {
      message: string;
      code?: string;
      details?: string;
      hint?: string;
    } | null;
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

/**
 * Pure simulation of the Dashboard Gate decision logic
 * (implemented in proxy.ts, DashboardLayout, and auth/callback/route.ts)
 */
function evaluateDashboardGate(params: {
  user: { id: string; email?: string } | null;
  authResult?: { isAuthorized: boolean; error?: string };
  pathname: string;
}): { action: "render" | "redirect"; destination?: string } {
  // Step 1: Authentication Gate (Proxy & Layout)
  if (!params.user) {
    if (isProtectedPath(params.pathname)) {
      return {
        action: "redirect",
        destination: `/login?returnTo=${encodeURIComponent(params.pathname)}`,
      };
    }
    return { action: "render" };
  }

  // Step 2: Authorization Gate (Layout & Callback)
  if (!params.authResult) {
    return { action: "redirect", destination: "/login?error=not_registered" };
  }

  if (params.authResult.error) {
    return { action: "redirect", destination: "/login?error=not_registered" };
  }

  if (!params.authResult.isAuthorized) {
    return { action: "redirect", destination: "/access-denied" };
  }

  return { action: "render" };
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

  // Both reads must start before waiting for either response.
  {
    const client = createMockSupabaseClient({});
    const started: string[] = [];
    const from = client.from.bind(client);
    const observed = new Proxy(client, {
      get(target, key) {
        if (key !== "from") return Reflect.get(target, key);
        return (table: "cohort_memberships" | "role_grants") => {
          started.push(table);
          return from(table);
        };
      },
    });
    const pending = getUserAuthorization(observed, "user-1");
    assert(
      started.includes("cohort_memberships") && started.includes("role_grants"),
      "Membership and role queries start together",
    );
    assert(!(await pending).isAuthorized, "Empty access results deny access");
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

  // Test 2b: Authorized Student Login (Paused Cohort Membership)
  {
    const client = createMockSupabaseClient({
      memberships: {
        data: [
          {
            id: "mem-paused",
            cohort_id: "cohort-1",
            status: "paused",
            academic_year: 1,
          },
        ],
        error: null,
      },
      roles: { data: [], error: null },
    });

    const res = await getUserAuthorization(client, "user-student-paused");
    assert(
      res.isAuthorized === true &&
        res.isStudent === true &&
        res.isStaff === false &&
        res.cohortMemberships[0]?.status === "paused",
      "Test 2b: Authorized student with paused cohort membership is preserved",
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
        res.error === "Authorization could not be verified." &&
        !res.error.includes("connection timeout"),
      "Test 8: Database query error is distinguished without exposing raw diagnostics",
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

  // Test 10: Unauthenticated user visits /welcome -> redirect to /login
  {
    const gateResult = evaluateDashboardGate({
      user: null,
      pathname: "/welcome",
    });
    assert(
      gateResult.action === "redirect" &&
        gateResult.destination === "/login?returnTo=%2Fwelcome",
      "Test 10: Unauthenticated user visiting /welcome is redirected to /login",
    );
  }

  // Test 11: Authenticated user with no membership or staff grant -> redirect to /access-denied
  {
    const gateResult = evaluateDashboardGate({
      user: { id: "user-unregistered", email: "unregistered@example.com" },
      authResult: { isAuthorized: false },
      pathname: "/welcome",
    });
    assert(
      gateResult.action === "redirect" &&
        gateResult.destination === "/access-denied",
      "Test 11: Authenticated user without registration is redirected to /access-denied",
    );
  }

  // Test 12: Active student -> Access granted to /welcome
  {
    const gateResult = evaluateDashboardGate({
      user: { id: "student-1", email: "student@vedam.org" },
      authResult: { isAuthorized: true },
      pathname: "/welcome",
    });
    assert(
      gateResult.action === "render",
      "Test 12: Active student is granted access to /welcome",
    );
  }

  // Test 13: Authorized staff member -> Access granted to /welcome
  {
    const gateResult = evaluateDashboardGate({
      user: { id: "mentor-1", email: "mentor@vedam.org" },
      authResult: { isAuthorized: true },
      pathname: "/welcome",
    });
    assert(
      gateResult.action === "render",
      "Test 13: Authorized staff member is granted access to /welcome",
    );
  }

  // Test 14: Invalid session or DB error -> redirect to /login with error param
  {
    const gateResult = evaluateDashboardGate({
      user: { id: "user-err" },
      authResult: { isAuthorized: false, error: "Database timeout" },
      pathname: "/welcome",
    });
    assert(
      gateResult.action === "redirect" &&
        gateResult.destination === "/login?error=not_registered",
      "Test 14: DB error during authorization evaluation redirects to /login safely without leaking details",
    );
  }

  // Test 15: Public unauthenticated route allowed without redirection
  {
    const gateResult = evaluateDashboardGate({
      user: null,
      pathname: "/login",
    });
    assert(
      gateResult.action === "render",
      "Test 15: Public unauthenticated route (/login) renders without redirect",
    );
  }

  // === Redirect Sanitization Security Tests (Open Redirect Prevention) ===

  // Test 16: Safe relative path allowed
  {
    const sanitized = sanitizeRedirectPath("/dashboard/missions");
    assert(
      sanitized === "/dashboard/missions",
      "Test 16: Valid relative path is preserved",
    );
  }

  // Test 17: Query params on relative path allowed
  {
    const sanitized = sanitizeRedirectPath("/welcome?tab=onboarding");
    assert(
      sanitized === "/welcome?tab=onboarding",
      "Test 17: Valid relative path with query parameters is preserved",
    );
  }

  // Test 18: Null or empty path defaults to /welcome
  {
    assert(
      sanitizeRedirectPath(null) === "/welcome" &&
        sanitizeRedirectPath("") === "/welcome",
      "Test 18: Null or empty destination defaults safely to /welcome",
    );
  }

  // Test 19: Protocol-relative URLs blocked
  {
    assert(
      sanitizeRedirectPath("//attacker.com") === "/welcome" &&
        sanitizeRedirectPath("//evil.org/phish") === "/welcome",
      "Test 19: Protocol-relative URLs (//) are rejected and default to /welcome",
    );
  }

  // Test 20: Absolute external URLs blocked
  {
    assert(
      sanitizeRedirectPath("https://malicious.com") === "/welcome" &&
        sanitizeRedirectPath("http://attacker.org") === "/welcome" &&
        sanitizeRedirectPath("javascript:alert(1)") === "/welcome",
      "Test 20: Absolute URLs and javascript schemes are rejected",
    );
  }

  // Test 21: Backslash-based bypass tricks blocked
  {
    assert(
      sanitizeRedirectPath("/\\attacker.com") === "/welcome" &&
        sanitizeRedirectPath("/attacker.com\\..") === "/welcome" &&
        sanitizeRedirectPath("\\\\attacker.com") === "/welcome",
      "Test 21: Backslash characters are rejected to prevent browser UNC/URL bypasses",
    );
  }

  // Test 22: CRLF injection blocked
  {
    assert(
      sanitizeRedirectPath("/welcome\r\nSet-Cookie: evil=1") === "/welcome",
      "Test 22: CRLF characters in path are rejected to prevent HTTP response splitting",
    );
  }

  // === Admissions Route Detection Tests (SEC-M01) ===

  // Test 23: Legitimate admissions route paths identified
  {
    assert(
      isAdmissionsRoute("/apply") === true &&
        isAdmissionsRoute("/apply/") === true &&
        isAdmissionsRoute("/apply?cohort=c01") === true &&
        isAdmissionsRoute("/apply?cohort=c01&step=2") === true,
      "Test 23: Legitimate /apply paths with optional trailing slashes and query params are correctly recognized",
    );
  }

  // Test 24: Substring and path manipulation attacks on admissions route rejected
  {
    assert(
      isAdmissionsRoute("/apply-evil") === false &&
        isAdmissionsRoute("/application") === false &&
        isAdmissionsRoute("/apply/evil") === false &&
        isAdmissionsRoute("/apply_extra") === false &&
        isAdmissionsRoute("/apply/../admin") === false &&
        isAdmissionsRoute("//apply") === false &&
        isAdmissionsRoute("/apply\\evil") === false &&
        isAdmissionsRoute("") === false &&
        isAdmissionsRoute(null) === false &&
        isAdmissionsRoute(undefined) === false,
      "Test 24: Substring, prefix, protocol-relative, backslash, and directory traversal attempts on /apply are strictly rejected",
    );
  }

  // === Authoritative Callback Decision Tests (SEC-M01 & Dashboard Gate Invariant) ===

  // Test 25: Authorized enrolled student redirected to requested destination
  {
    const target = determineCallbackRedirect({
      isAuthorized: true,
      destination: "/settings",
    });
    assert(
      target === "/settings",
      "Test 25: Authorized enrolled student is redirected to their valid requested destination",
    );
  }

  // Test 26: Authorized staff member redirected to privileged area
  {
    const target = determineCallbackRedirect({
      isAuthorized: true,
      destination: "/admin/policies",
    });
    assert(
      target === "/admin/policies",
      "Test 26: Authorized staff member is redirected to requested destination",
    );
  }

  // Test 27: Authorized user defaults to /welcome if destination is empty or external
  {
    const target1 = determineCallbackRedirect({
      isAuthorized: true,
      destination: null,
    });
    const target2 = determineCallbackRedirect({
      isAuthorized: true,
      destination: "https://evil.com",
    });
    assert(
      target1 === "/welcome" && target2 === "/welcome",
      "Test 27: Authorized user with empty or malicious external destination defaults safely to /welcome",
    );
  }

  // Test 28: Un-enrolled applicant redirected to /apply if destination is /apply
  {
    const target = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/apply",
    });
    assert(
      target === "/apply",
      "Test 28: Un-enrolled applicant signing in from /apply is permitted to return to /apply (SEC-M01 resolved)",
    );
  }

  // Test 29: Un-enrolled applicant with query params permitted to return to /apply?cohort=c01
  {
    const target = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/apply?cohort=c01&step=1",
    });
    assert(
      target === "/apply?cohort=c01&step=1",
      "Test 29: Un-enrolled applicant with cohort query parameters returns to /apply with parameters preserved",
    );
  }

  // Test 30: Un-enrolled user attempting /welcome -> /access-denied
  {
    const target = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/welcome",
    });
    assert(
      target === "/access-denied",
      "Test 30: Un-enrolled user attempting to access /welcome is strictly redirected to /access-denied",
    );
  }

  // Test 31: Un-enrolled user attempting /settings -> /access-denied
  {
    const target = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/settings",
    });
    assert(
      target === "/access-denied",
      "Test 31: Un-enrolled user attempting to access /settings is strictly redirected to /access-denied",
    );
  }

  // Test 32: Un-enrolled user attempting /admin -> /access-denied
  {
    const target = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/admin/policies",
    });
    assert(
      target === "/access-denied",
      "Test 32: Un-enrolled user attempting to access /admin is strictly redirected to /access-denied",
    );
  }

  // Test 33: Un-enrolled user with null or empty destination -> /access-denied
  {
    const target = determineCallbackRedirect({
      isAuthorized: false,
      destination: null,
    });
    assert(
      target === "/access-denied",
      "Test 33: Un-enrolled user with null destination defaults strictly to /access-denied (not /welcome)",
    );
  }

  // Test 34: Un-enrolled user attempting bypass trick on /apply -> /access-denied
  {
    const target1 = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/apply-evil",
    });
    const target2 = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/application",
    });
    const target3 = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/apply/evil",
    });
    const target4 = determineCallbackRedirect({
      isAuthorized: false,
      destination: "//attacker.com/apply",
    });
    assert(
      target1 === "/access-denied" &&
        target2 === "/access-denied" &&
        target3 === "/access-denied" &&
        target4 === "/access-denied",
      "Test 34: Malicious/substring variations of /apply redirect un-enrolled users strictly to /access-denied",
    );
  }

  // Test 35: CRLF or backslash injection by un-enrolled user -> /access-denied
  {
    const target1 = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/apply\r\nevil",
    });
    const target2 = determineCallbackRedirect({
      isAuthorized: false,
      destination: "/apply\\evil",
    });
    assert(
      target1 === "/access-denied" && target2 === "/access-denied",
      "Test 35: CRLF or backslash injection attempts redirect un-enrolled users strictly to /access-denied",
    );
  }

  // === Protected Routes Parity Tests (Fix 2: /rewards and /alumni) ===

  // Test 36: Unauthenticated user visiting /rewards -> redirect to /login
  {
    const gateResult = evaluateDashboardGate({
      user: null,
      pathname: "/rewards",
    });
    assert(
      gateResult.action === "redirect" &&
        gateResult.destination === "/login?returnTo=%2Frewards",
      "Test 36: Unauthenticated access to /rewards redirects to /login",
    );
  }

  // Test 37: Unauthenticated user visiting nested /rewards/vouchers -> redirect to /login
  {
    const gateResult = evaluateDashboardGate({
      user: null,
      pathname: "/rewards/vouchers",
    });
    assert(
      gateResult.action === "redirect" &&
        gateResult.destination === "/login?returnTo=%2Frewards%2Fvouchers",
      "Test 37: Unauthenticated access to nested /rewards/vouchers redirects to /login",
    );
  }

  // Test 38: Unauthenticated user visiting /alumni -> redirect to /login
  {
    const gateResult = evaluateDashboardGate({
      user: null,
      pathname: "/alumni",
    });
    assert(
      gateResult.action === "redirect" &&
        gateResult.destination === "/login?returnTo=%2Falumni",
      "Test 38: Unauthenticated access to /alumni redirects to /login",
    );
  }

  // Test 39: Unauthenticated user visiting nested /alumni/directory -> redirect to /login
  {
    const gateResult = evaluateDashboardGate({
      user: null,
      pathname: "/alumni/directory",
    });
    assert(
      gateResult.action === "redirect" &&
        gateResult.destination === "/login?returnTo=%2Falumni%2Fdirectory",
      "Test 39: Unauthenticated access to nested /alumni/directory redirects to /login",
    );
  }

  // Test 40: Overmatching prevention on sibling route prefixes
  {
    const rewardsPublicMatch = isProtectedPath("/rewards-public");
    const alumniShowcaseMatch = isProtectedPath("/alumni-showcase");
    const welcomeHomeMatch = isProtectedPath("/welcome-home");
    const adminPanelMatch = isProtectedPath("/administrator");

    assert(
      !rewardsPublicMatch &&
        !alumniShowcaseMatch &&
        !welcomeHomeMatch &&
        !adminPanelMatch,
      "Test 40: Overmatching prevention: sibling prefixes (/rewards-public, /alumni-showcase, /welcome-home, /administrator) are not protected",
    );
  }

  // Test 41: All designated protected prefixes are validated
  {
    const allPrefixesCovered = PROTECTED_ROUTE_PREFIXES.every(
      (prefix) =>
        isProtectedPath(prefix) && isProtectedPath(`${prefix}/nested-child`),
    );
    assert(
      allPrefixesCovered,
      "Test 41: All defined protected prefixes are protected for exact and nested paths",
    );
  }

  // Test 42: Public marketing and auth routes are not protected
  {
    const publicPaths = [
      "/",
      "/login",
      "/apply",
      "/policies",
      "/programme",
      "/events",
      "/showcase",
      "/access-denied",
    ];
    const noneProtected = publicPaths.every((p) => !isProtectedPath(p));
    assert(
      noneProtected,
      "Test 42: Public routes (/login, /policies, /showcase, etc.) are strictly not protected",
    );
  }

  // Test 43: Malformed or non-slash paths return false safely
  {
    assert(
      !isProtectedPath("") &&
        !isProtectedPath("rewards") &&
        !isProtectedPath("///") &&
        !isProtectedPath("null"),
      "Test 43: Empty, non-slash, or invalid path strings return false safely",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
