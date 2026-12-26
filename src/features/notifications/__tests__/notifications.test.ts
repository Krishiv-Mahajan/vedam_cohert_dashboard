import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canAccessSystemAdmin,
  canDispatchNotifications,
} from "@/features/administration/utils/admin-authorization";
import { resolveNavigation } from "@/components/layout/resolve-navigation";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

import { normalizeSafeInternalPath } from "@/features/notifications/utils/safe-path";

function makeAuth(
  roles: Array<{
    role: string;
    scope_type: string;
    scope_id?: string | null;
  }>,
  isStudent = false,
): UserAuthorizationResult {
  return {
    isAuthorized: isStudent || roles.length > 0,
    isStudent,
    isStaff: roles.length > 0,
    activeRoles: roles.map((r, idx) => ({
      id: `grant-${idx}`,
      role: r.role,
      scope_type: r.scope_type,
      scope_id: r.scope_id ?? null,
      status: "active",
    })),
    cohortMemberships: isStudent
      ? [
          {
            id: "mem-1",
            cohort_id: "cohort-1",
            status: "active",
            primary_track_id: null,
          },
        ]
      : [],
    error: null,
  } as unknown as UserAuthorizationResult;
}

describe("Module 09: Notifications & Settings RBAC, Navigation, and Validation", () => {
  it("allows community_publisher, governance, and platform_admin to dispatch notifications", () => {
    assert.equal(
      canDispatchNotifications(
        makeAuth([{ role: "community_publisher", scope_type: "cohort" }]),
      ),
      true,
    );
    assert.equal(
      canDispatchNotifications(
        makeAuth([{ role: "governance", scope_type: "global" }]),
      ),
      true,
    );
    assert.equal(
      canDispatchNotifications(
        makeAuth([{ role: "platform_admin", scope_type: "global" }]),
      ),
      true,
    );
  });

  it("denies students, mentors, and track leads from dispatching notifications", () => {
    assert.equal(canDispatchNotifications(makeAuth([], true)), false);
    assert.equal(
      canDispatchNotifications(
        makeAuth([{ role: "mentor", scope_type: "pod" }]),
      ),
      false,
    );
    assert.equal(
      canDispatchNotifications(
        makeAuth([{ role: "track_lead", scope_type: "track" }]),
      ),
      false,
    );
  });

  it("restricts A08 System Settings to global platform_admin and governance", () => {
    assert.equal(
      canAccessSystemAdmin(
        makeAuth([{ role: "platform_admin", scope_type: "global" }]),
      ),
      true,
    );
    assert.equal(
      canAccessSystemAdmin(
        makeAuth([{ role: "governance", scope_type: "global" }]),
      ),
      true,
    );
    assert.equal(
      canAccessSystemAdmin(
        makeAuth([{ role: "community_publisher", scope_type: "global" }]),
      ),
      false,
    );
    assert.equal(canAccessSystemAdmin(makeAuth([], true)), false);
  });

  it("registers /notifications for authorized users and /admin/notifications only for dispatchers", () => {
    const studentNav = resolveNavigation(makeAuth([], true));
    assert.ok(
      studentNav.primaryItems.some((item) => item.href === "/notifications"),
    );
    assert.equal(
      studentNav.adminWorkspaceItems.some(
        (item) => item.href === "/admin/notifications",
      ),
      false,
    );

    const publisherNav = resolveNavigation(
      makeAuth([{ role: "community_publisher", scope_type: "cohort" }]),
    );
    assert.ok(
      publisherNav.primaryItems.some((item) => item.href === "/notifications"),
    );
    assert.ok(
      publisherNav.adminWorkspaceItems.some(
        (item) => item.href === "/admin/notifications",
      ),
    );
  });

  it("validates strict same-origin deep links and rejects control chars, dot-segment bypasses, and protocol-relative URLs", () => {
    const validPaths = ["/app/missions", "/app/missions?tab=active#top", "/"];
    for (const p of validPaths) {
      const result = normalizeSafeInternalPath(p);
      assert.equal(result, p);
      assert.equal(
        new URL(result!, "https://vedam.local").origin,
        "https://vedam.local",
      );
    }

    assert.equal(normalizeSafeInternalPath("//evil.com"), null);
    assert.equal(normalizeSafeInternalPath("/\\evil.com"), null);
    assert.equal(normalizeSafeInternalPath("/a/..//evil.com"), null);
    assert.equal(normalizeSafeInternalPath("/x/..//example.org/path"), null);
    assert.equal(normalizeSafeInternalPath("/app\t//evil.com"), null);
    assert.equal(normalizeSafeInternalPath("/app\n/evil"), null);
    assert.equal(normalizeSafeInternalPath("https://evil.com"), null);
  });
});
