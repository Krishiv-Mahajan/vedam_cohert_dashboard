import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSubNav } from "@/components/layout";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getAdminCohorts,
  CohortsInbox,
  canAccessCohortAdmin,
  getAdminSubNavCapabilities,
} from "@/features/administration";

export const metadata: Metadata = {
  title: "Cohort Administration (F30 / A01) | Vedam School of Technology",
  description:
    "Configure cohort metadata, academic year intake eligibility, calendar schedules, and track capacity allocations.",
};

export default async function SettingsCohortsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 1. Evaluate user authorization & staff roles
  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessCohortAdmin(authResult)) {
    redirect("/access-denied");
  }

  const isPlatformAdmin = authResult.activeRoles.some(
    (r) => r.role === "platform_admin",
  );
  const isGovernance =
    isPlatformAdmin ||
    authResult.activeRoles.some((r) => r.role === "governance");
  const isCurriculumLead = authResult.activeRoles.some(
    (r) => r.role === "curriculum_lead",
  );

  const navCapabilities = getAdminSubNavCapabilities(authResult);

  // 2. Fetch all cohorts
  const cohorts = await getAdminCohorts();

  return (
    <div className="py-6 sm:py-8">
      {/* Main Content Area */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <AdminSubNav className="mb-6" capabilities={navCapabilities} />

        {/* Title */}
        <div className="mb-6">
          <h1 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Cohort Configuration &amp; Management (F30)
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Manage cohort settings, intake year eligibility, calendar schedules,
            and 4-track capacity allocations.
          </p>
        </div>

        {/* Read-Only Notice if not governance / curriculum_lead */}
        {!isGovernance && !isCurriculumLead && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
            <span className="font-semibold">Notice:</span> You are viewing the
            cohort desk in read-only mode. Creating cohorts, drafting calendar
            versions, and managing track capacities require a{" "}
            <strong>governance</strong> or <strong>curriculum_lead</strong> role
            grant.
          </div>
        )}

        {/* Cohorts Inbox Component */}
        <CohortsInbox
          cohorts={cohorts}
          isGovernance={isGovernance}
          isCurriculumLead={isCurriculumLead}
        />
      </main>
    </div>
  );
}
