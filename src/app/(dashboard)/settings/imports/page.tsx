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
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { getAdminImportJobs, ImportsInbox } from "@/features/administration";

export const metadata: Metadata = {
  title: "Programme & Cohort Imports (F33 / A06) | Vedam School of Technology",
  description:
    "Bulk import, preview, dry-run reconciliation, and two-person approval workflows for curriculum schedules, phases, and sessions.",
};

export default async function SettingsImportsPage() {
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
  const isCurriculumLead = authResult.activeRoles.some(
    (r) => r.role === "curriculum_lead",
  );
  const isPlatformAdmin = authResult.activeRoles.some(
    (r) => r.role === "platform_admin",
  );

  const canCreate = isGovernance || isCurriculumLead || isPlatformAdmin;

  // 2. Fetch cohorts for the filter and creation dropdown
  const { data: cohortsData } = await supabase
    .from("cohorts")
    .select("id, code, name")
    .order("intake_number", { ascending: true });

  const cohorts = (cohortsData || []).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
  }));

  // 3. Fetch import jobs
  const jobs = await getAdminImportJobs();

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
              Imports &amp; Reconcile Desk (A06)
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
              Programme &amp; Cohort Ingestion (F33)
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              Desk A06: Structured curriculum and programme imports with dry-run
              diffs and two-person approval.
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
            <span className="flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-900 shadow-2xs">
              <FileSpreadsheet className="h-3.5 w-3.5 text-purple-700" />
              <span>Imports (A06)</span>
            </span>
          </div>
        </div>

        {/* Read-Only Notice if not governance / curriculum_lead */}
        {!canCreate && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
            <span className="font-semibold">Notice:</span> You are viewing the
            import desk in read-only mode. Staging imports, approving batches,
            and executing live changes require a <strong>governance</strong> or{" "}
            <strong>curriculum_lead</strong> role grant.
          </div>
        )}

        {/* Imports Inbox Component */}
        <ImportsInbox jobs={jobs} cohorts={cohorts} canCreate={canCreate} />
      </main>
    </div>
  );
}
