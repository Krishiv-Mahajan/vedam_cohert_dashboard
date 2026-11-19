import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import {
  User,
  ArrowLeft,
  Layers,
  Scale,
  GraduationCap,
  FileSpreadsheet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getActiveRoleGrants,
  getPendingRoleGrants,
  getRoleGrantHistory,
  RoleGrantsInbox,
  APP_ROLES,
  GRANT_SCOPE_TYPES,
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
    <div className="min-h-screen bg-[#FAF8FF]">
      {/* Top Header */}
      <header className="border-b border-purple-100 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/welcome">
              <Image
                src="/brand/vedam-logo.png"
                alt="Vedam School of Technology"
                width={140}
                height={40}
                className="h-8 w-auto object-contain"
                priority
              />
            </Link>
            <span className="text-gray-300">|</span>
            <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
              Roles & Access Desk (A08)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/welcome"
              className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-purple-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Navigation Breadcrumb / Settings Navigation */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">
              Scoped Roles & Access Control
            </h1>
            <p className="mt-1 text-xs text-gray-500">
              Audit staff permissions, review two-person role requests, and
              manage access revocations.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/settings/profile"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <User className="h-3.5 w-3.5 text-gray-500" />
              <span>Personal Profile</span>
            </Link>
            <Link
              href="/settings/policies"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Scale className="h-3.5 w-3.5 text-gray-500" />
              <span>Policies &amp; Governance</span>
            </Link>
            <Link
              href="/approvals"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Layers className="h-3.5 w-3.5 text-gray-500" />
              <span>Operational Approvals</span>
            </Link>
            <Link
              href="/settings/cohorts"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <GraduationCap className="h-3.5 w-3.5 text-gray-500" />
              <span>Cohorts</span>
            </Link>
            <Link
              href="/settings/imports"
              className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-gray-500" />
              <span>Imports</span>
            </Link>
          </div>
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
