import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getAdminImportJobs,
  ImportsInbox,
  canAccessImportsAdmin,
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
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Settings · Imports
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Roster &amp; Programme Imports
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Structured curriculum, roster, and programme imports with dry-run
          diffs and two-person approval.
        </p>
      </section>

      {/* Read-Only Notice if not governance / curriculum_lead */}
      {!canCreate && (
        <div className="rounded-xl border border-[#fef3c7] bg-[#fef3c7] p-4 text-xs font-medium text-[#92400e]">
          <span className="font-semibold">Notice:</span> You are viewing the
          import desk in read-only mode. Staging imports, approving batches, and
          executing live changes require a <strong>governance</strong> or{" "}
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
    </div>
  );
}
