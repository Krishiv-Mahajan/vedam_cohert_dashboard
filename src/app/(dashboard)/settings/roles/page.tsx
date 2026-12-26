import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getActiveRoleGrants } from "@/features/administration/queries/get-active-role-grants";
import { getPendingRoleGrants } from "@/features/administration/queries/get-pending-role-grants";
import { getRoleGrantHistory } from "@/features/administration/queries/get-role-grant-history";
import { RoleGrantsInbox } from "@/features/administration/components/role-grants-inbox";
import {
  APP_ROLES,
  GRANT_SCOPE_TYPES,
  type AppRole,
  type GrantScopeType,
} from "@/features/administration/types/roles";
import { canAccessRolesAdmin } from "@/features/administration/utils/admin-authorization";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Role & Access Management | Vedam School of Technology",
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
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { user, authResult } = identity;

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
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Settings · Roles
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Roles &amp; Grants
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Audit staff permissions, review two-person role requests, and manage
          access revocations.{" "}
          <span className="font-mono text-xs text-muted-foreground/80">
            (Signed in as #{user.id.slice(0, 8)})
          </span>
        </p>
      </section>

      {/* Non-Admin Notice if applicable */}
      {!isGovOrAdmin && (
        <div className="rounded-xl border border-[#fef3c7] bg-[#fef3c7] p-4 text-xs font-medium text-[#92400e]">
          <span className="font-semibold">Notice:</span> You are viewing your
          own personal role grants under row-level security. Administrative
          access and decision workflows require an active governance or platform
          administrator grant.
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
    </div>
  );
}
