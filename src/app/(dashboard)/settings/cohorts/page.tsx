import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  getAdminCohorts,
  CohortsInbox,
  canAccessCohortAdmin,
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

  // 2. Fetch all cohorts
  const cohorts = await getAdminCohorts();

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1">
        <span className="text-xs font-semibold tracking-wider text-primary uppercase">
          Settings · Cohorts
        </span>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Cohorts &amp; Tracks
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Manage cohort settings, intake year eligibility, calendar schedules,
          and 4-track capacity allocations.
        </p>
      </section>

      {/* Read-Only Notice if not governance / curriculum_lead */}
      {!isGovernance && !isCurriculumLead && (
        <div className="rounded-xl border border-[#fef3c7] bg-[#fef3c7] p-4 text-xs font-medium text-[#92400e]">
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
    </div>
  );
}
