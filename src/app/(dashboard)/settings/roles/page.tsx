import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSubNav } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getActiveRoleGrants,
  getPendingRoleGrants,
  getRoleGrantHistory,
  RoleGrantsInbox,
  APP_ROLES,
  GRANT_SCOPE_TYPES,
  canAccessRolesAdmin,
  getAdminSubNavCapabilities,
  type AppRole,
  type GrantScopeType,
} from "@/features/administration";

export const metadata: Metadata = {
  title: "Role & Access Management (F31) | Vedam School of Technology",
  description:
    "Review scoped staff role assignments, manage governance approvals, and revoke active grants.",
};

interface RolesPageProps {
  searchParams: Promise<{
    tab?: string;
    page?: string;
    role?: string;
    scopeType?: string;
    status?: string;
  }>;
}

export default async function SettingsRolesPage({
  searchParams,
}: RolesPageProps) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 1. Evaluate user authorization & staff roles
  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessRolesAdmin(authResult)) {
    redirect("/access-denied");
  }

  const isGovernance = authResult.activeRoles.some(
    (r) => r.role === "governance",
  );
  const isPlatformAdmin = authResult.activeRoles.some(
    (r) => r.role === "platform_admin",
  );
  const isGovOrAdmin = isGovernance || isPlatformAdmin;
  const navCapabilities = getAdminSubNavCapabilities(authResult);

  // 2. Parse query parameters
  const resolvedParams = await searchParams;

  const rawTab = resolvedParams.tab;
  const activeTab: "active" | "pending" | "history" =
    rawTab === "pending" || rawTab === "history" ? rawTab : "active";

  const rawPage = parseInt(resolvedParams.page ?? "1", 10);
  const page = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;

  const rawRole = resolvedParams.role as AppRole | undefined;
  const role = rawRole && APP_ROLES.includes(rawRole) ? rawRole : undefined;

  const rawScopeType = resolvedParams.scopeType as GrantScopeType | undefined;
  const scopeType =
    rawScopeType && GRANT_SCOPE_TYPES.includes(rawScopeType)
      ? rawScopeType
      : undefined;

  const status = resolvedParams.status;

  const filterOptions = {
    page,
    limit: 15,
    role,
    scopeType,
    status: status as
      | "active"
      | "pending_approval"
      | "rejected"
      | "revoked"
      | "expired"
      | "all"
      | undefined,
  };

  // 3. Fetch data based on active tab
  let result;
  if (activeTab === "pending") {
    result = await getPendingRoleGrants({ page, limit: 15 });
  } else if (activeTab === "history") {
    result = await getRoleGrantHistory(filterOptions);
  } else {
    result = await getActiveRoleGrants(filterOptions);
  }

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <AdminSubNav className="mb-6" capabilities={navCapabilities} />

        {/* Header Title */}
        <div className="mb-6">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Scoped Roles & Access Control
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Audit staff permissions, review two-person role requests, and manage
            access revocations.
          </p>
        </div>

        {/* Non-Admin Notice if applicable */}
        {!isGovOrAdmin && (
          <div className="text-amber-850 mb-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs">
            <span className="font-semibold">Notice:</span> You are viewing your
            own personal role grants under row-level security. Administrative
            access and decision workflows require an active governance or
            platform administrator grant.
          </div>
        )}

        {/* Role Grants Management Desk */}
        <RoleGrantsInbox
          activeTab={activeTab}
          result={result}
          selectedRole={role}
          selectedScopeType={scopeType}
          selectedStatus={status}
          currentUserId={user.id}
          isGovernance={isGovernance}
          isPlatformAdmin={isPlatformAdmin}
        />
      </main>
    </div>
  );
}
