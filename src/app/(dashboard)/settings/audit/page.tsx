import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getAuditEvents } from "@/features/administration/queries/get-audit-events";
import { AuditInbox } from "@/features/administration/components/audit-inbox";
import { canAccessAuditAdmin } from "@/features/administration/utils/admin-authorization";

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
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { authResult, supabase } = identity;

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
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Settings · Audit
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Audit Trail
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Immutable record of who changed a decision, balance, stock record, or
          permission and why.
        </p>
      </section>

      {/* Access Warning if user lacks auditor role */}
      {!canInspect ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-12 text-center shadow-card">
          <div className="rounded-full bg-[#fef3c7] p-3 text-[#92400e]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-zinc-900">
            Audit Inspection Restricted
          </h3>
          <p className="mt-1 max-w-md text-xs text-zinc-500">
            You are signed in as an authorized user, but audit trail inspection
            (Desk A07) requires an active Governance Officer or Platform
            Administrator grant.
          </p>
          <Link
            href="/welcome"
            className="mt-6 rounded-full bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-[#5c0fb0]"
          >
            Return to Dashboard
          </Link>
        </div>
      ) : (
        <AuditInbox initialData={auditData} cohorts={cohorts} />
      )}
    </div>
  );
}
