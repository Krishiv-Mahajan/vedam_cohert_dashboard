import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminSubNav } from "@/components/layout";
import { ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getAuditEvents,
  AuditInbox,
  canAccessAuditAdmin,
  getAdminSubNavCapabilities,
} from "@/features/administration";

export const metadata: Metadata = {
  title: "Audit Trail & Provenance (F34 / A07) | Vedam School of Technology",
  description:
    "Immutable append-only business event log. Inspect who changed decisions, balances, stock, or permissions and why.",
};

interface SettingsAuditPageProps {
  searchParams: Promise<{
    cohortId?: string;
    entityTable?: string;
    action?: string;
    startDate?: string;
    endDate?: string;
    searchQuery?: string;
    page?: string;
    pageSize?: string;
  }>;
}

export default async function SettingsAuditPage({
  searchParams,
}: SettingsAuditPageProps) {
  const resolvedParams = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 1. Evaluate user authorization & staff roles
  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessAuditAdmin(authResult)) {
    redirect("/access-denied");
  }

  const isGovernance = authResult.activeRoles.some(
    (r) => r.role === "governance",
  );
  const isPlatformAdmin = authResult.activeRoles.some(
    (r) => r.role === "platform_admin",
  );

  const canInspect = isGovernance || isPlatformAdmin;
  const navCapabilities = getAdminSubNavCapabilities(authResult);

  // 2. Fetch accessible cohorts for filter dropdown
  const { data: cohortsData } = await supabase
    .from("cohorts")
    .select("id, code, name")
    .order("intake_number", { ascending: true });

  const cohorts = (cohortsData || []).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
  }));

  // 3. Fetch audit events
  const page = resolvedParams.page ? parseInt(resolvedParams.page, 10) : 1;
  const auditData = await getAuditEvents({
    cohortId: resolvedParams.cohortId,
    entityTable: resolvedParams.entityTable,
    action: resolvedParams.action,
    startDate: resolvedParams.startDate,
    endDate: resolvedParams.endDate,
    searchQuery: resolvedParams.searchQuery,
    page: isNaN(page) ? 1 : page,
    pageSize: 25,
  });

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <AdminSubNav className="mb-6" capabilities={navCapabilities} />

        {/* Title */}
        <div className="mb-6">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Audit Trail Inspection (F34)
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Desk A07: Immutable record of who changed a decision, balance, stock
            record, or permission and why.
          </p>
        </div>

        {/* Access Warning if user lacks auditor role */}
        {!canInspect ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center shadow-xs">
            <div className="rounded-full bg-amber-50 p-3 text-amber-700">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-bold text-zinc-900">
              Audit Inspection Restricted
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              You are signed in as an authorized user, but audit trail
              inspection (Desk A07) requires an active Governance Officer or
              Platform Administrator grant.
            </p>
            <Link
              href="/welcome"
              className="mt-6 rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800"
            >
              Return to Dashboard
            </Link>
          </div>
        ) : (
          <AuditInbox initialData={auditData} cohorts={cohorts} />
        )}
      </main>
    </div>
  );
}
