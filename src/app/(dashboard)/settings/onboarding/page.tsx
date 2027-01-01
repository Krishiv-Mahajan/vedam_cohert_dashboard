import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getAdminCohorts } from "@/features/administration/queries/get-admin-cohorts";
import { getCohortOnboardingSetup } from "@/features/identity/queries/get-cohort-onboarding-setup";
import { OnboardingSetupDesk } from "@/features/identity/components/onboarding-setup-desk";
import { canAccessCohortAdmin } from "@/features/administration/utils/admin-authorization";
import { EmptyState } from "@/components/shared";

export const metadata: Metadata = {
  title: "Onboarding Steps & Setup Progress | Vedam School of Technology",
  description:
    "Configure developer onboarding checklist steps and monitor student setup progress across cohorts.",
};

interface SettingsOnboardingPageProps {
  searchParams?: Promise<{
    cohortId?: string;
  }>;
}

export default async function SettingsOnboardingPage({
  searchParams,
}: SettingsOnboardingPageProps) {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/settings/onboarding");
  }
  const { authResult } = identity;

  if (!canAccessCohortAdmin(authResult)) {
    redirect("/access-denied");
  }

  const cohorts = await getAdminCohorts();
  const resolvedParams = searchParams ? await searchParams : {};

  if (cohorts.length === 0) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <EmptyState
          title="No cohorts found"
          description="Create a cohort in Cohorts & Tracks before configuring cohort onboarding steps."
          action={
            <Link
              href="/settings/cohorts"
              className="inline-flex items-center rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800"
            >
              Open Cohorts &amp; Tracks
            </Link>
          }
        />
      </main>
    );
  }

  const selectedCohort =
    cohorts.find((c) => c.id === resolvedParams.cohortId) ??
    cohorts.find((c) => c.status !== "draft") ??
    cohorts[0];

  const onboardingSetup = await getCohortOnboardingSetup(selectedCohort.id);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {cohorts.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
          <span className="font-semibold text-foreground">Cohort:</span>
          <div className="flex flex-wrap gap-2">
            {cohorts.map((cohort) => {
              const isSelected = cohort.id === selectedCohort.id;
              return (
                <Link
                  key={cohort.id}
                  href={`/settings/onboarding?cohortId=${cohort.id}`}
                  className={`rounded-full px-3 py-1 font-medium transition-colors ${
                    isSelected
                      ? "bg-purple-700 text-white"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cohort.code}
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <OnboardingSetupDesk
        cohortId={selectedCohort.id}
        cohortCode={selectedCohort.code}
        cohortName={selectedCohort.name}
        steps={onboardingSetup.steps}
        studentProgress={onboardingSetup.studentProgress}
        canManageSteps={onboardingSetup.canManageSteps}
        canManageGlobalSteps={onboardingSetup.canManageGlobalSteps}
      />
    </main>
  );
}
