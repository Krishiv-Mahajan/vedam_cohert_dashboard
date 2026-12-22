import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  canAccessProgrammeHealth,
  getProgrammeHealth,
} from "@/features/administration";
import { getAuthorizedReportingFilterOptions } from "@/features/administration/queries/get-reporting-filter-options";
import { ProgrammeHealthView } from "@/features/administration/components/programme-health-view";
import { ErrorState, EmptyState } from "@/components/shared";

export const metadata: Metadata = {
  title:
    "Programme Health Reporting (F29 / W01 / A03) | Vedam School of Technology",
  description:
    "Operational overview of learning progress, review queues, mentor capacity, and blocker health.",
};

interface ReportingPageProps {
  searchParams: Promise<{
    cohortId?: string;
    trackId?: string;
    windowDays?: string;
  }>;
}

export default async function ProgrammeHealthPage({
  searchParams,
}: ReportingPageProps) {
  const supabase = await createClient();

  // 1. Server-Side Authentication Verification
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login?returnTo=/reporting");
  }

  // 2. Server-Side Authorization Verification (Capability-based + Scope)
  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessProgrammeHealth(authResult)) {
    redirect("/access-denied");
  }

  const resolvedParams = await searchParams;

  // 3. Resolve Authorized Filter Options (Cohorts & Tracks)
  const filterOptions = await getAuthorizedReportingFilterOptions(
    authResult,
    resolvedParams.cohortId,
    resolvedParams.trackId,
  );

  // If user has reporting capability but no cohorts are assigned/available
  if (filterOptions.cohorts.length === 0 || !filterOptions.effectiveCohortId) {
    return (
      <div className="py-6 sm:py-8">
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EmptyState
            title="No Assigned Cohorts"
            description="You are authorized for programme health reporting, but no active cohorts match your current role scope. Contact governance if you require cohort access."
          />
        </main>
      </div>
    );
  }

  // If track lead has no assigned tracks in the effective cohort
  if (
    filterOptions.isTrackLead &&
    (!filterOptions.effectiveTrackId || filterOptions.tracks.length === 0)
  ) {
    return (
      <div className="py-6 sm:py-8">
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EmptyState
            title="No Assigned Tracks"
            description="You are authorized as a track lead, but you have no assigned tracks in this cohort. Contact governance to grant track-lead scope for this cohort."
          />
        </main>
      </div>
    );
  }

  const windowDays = resolvedParams.windowDays
    ? parseInt(resolvedParams.windowDays, 10)
    : undefined;

  // 4. Query Programme Health Report
  const healthResult = await getProgrammeHealth({
    cohortId: filterOptions.effectiveCohortId,
    trackId: filterOptions.effectiveTrackId || undefined,
    windowDays: Number.isFinite(windowDays) ? windowDays : undefined,
  });

  if (!healthResult.success || !healthResult.report) {
    return (
      <div className="py-6 sm:py-8">
        <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <ErrorState
            title="Reporting Compilation Failed"
            message={
              healthResult.error ||
              "An unexpected error occurred while compiling the programme health report."
            }
          />
        </main>
      </div>
    );
  }

  return (
    <div className="py-6 sm:py-8">
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ProgrammeHealthView
          report={healthResult.report}
          cohorts={filterOptions.cohorts}
          tracks={filterOptions.tracks}
          selectedCohortId={filterOptions.effectiveCohortId}
          selectedTrackId={filterOptions.effectiveTrackId}
          selectedWindowDays={windowDays}
          isTrackLead={filterOptions.isTrackLead}
          canChangeCohort={filterOptions.canChangeCohort}
          canChangeTrack={filterOptions.canChangeTrack}
          canExport={true}
        />
      </main>
    </div>
  );
}
