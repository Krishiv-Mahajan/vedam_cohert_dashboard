import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSubNav } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getAdminImportJobs,
  ImportsInbox,
  canAccessImportsAdmin,
  getAdminSubNavCapabilities,
} from "@/features/administration";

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
  if (!canAccessImportsAdmin(authResult)) {
    redirect("/access-denied");
  }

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
  const navCapabilities = getAdminSubNavCapabilities(authResult);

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
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <AdminSubNav className="mb-6" capabilities={navCapabilities} />

        {/* Title */}
        <div className="mb-6">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Programme &amp; Cohort Ingestion (F33)
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Desk A06: Structured curriculum and programme imports with dry-run
            diffs and two-person approval.
          </p>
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
        <ImportsInbox
          jobs={jobs}
          cohorts={cohorts}
          canCreate={canCreate}
          canImportRoster={authResult.activeRoles.some(
            (grant) =>
              grant.role === "governance" && grant.scope_type === "global",
          )}
        />
      </main>
    </div>
  );
}
