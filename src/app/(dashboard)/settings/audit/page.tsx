import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  User,
  Shield,
  Layers,
  Scale,
  GraduationCap,
  FileSpreadsheet,
  History,
  ShieldAlert,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { getAuditEvents, AuditInbox } from "@/features/administration";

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
            <span className="text-zinc-300">|</span>
            <span className="text-xs font-semibold tracking-wide text-purple-900 uppercase">
              Audit &amp; Provenance Desk (A07)
            </span>
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/welcome"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-purple-900"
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
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl">
              Audit Trail Inspection (F34)
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Desk A07: Immutable record of who changed a decision, balance,
              stock record, or permission and why.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/settings/profile"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <User className="h-3.5 w-3.5 text-zinc-500" />
              <span>Profile</span>
            </Link>
            <Link
              href="/settings/roles"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Shield className="h-3.5 w-3.5 text-zinc-500" />
              <span>Roles &amp; Access</span>
            </Link>
            <Link
              href="/settings/policies"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Scale className="h-3.5 w-3.5 text-zinc-500" />
              <span>Policies</span>
            </Link>
            <Link
              href="/approvals"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Layers className="h-3.5 w-3.5 text-zinc-500" />
              <span>Approvals</span>
            </Link>
            <Link
              href="/settings/cohorts"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <GraduationCap className="h-3.5 w-3.5 text-zinc-500" />
              <span>Cohorts</span>
            </Link>
            <Link
              href="/settings/imports"
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-500" />
              <span>Imports (A06)</span>
            </Link>
            <span className="flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-900 shadow-2xs">
              <History className="h-3.5 w-3.5 text-purple-700" />
              <span>Audit Trail (A07)</span>
            </span>
          </div>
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
