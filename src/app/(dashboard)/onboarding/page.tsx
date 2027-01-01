import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getStudentOnboarding } from "@/features/identity/queries/get-student-onboarding";
import { OnboardingChecklist } from "@/features/identity/components/onboarding-checklist";
import { DiagnosticPracticalCard } from "@/features/identity/components/diagnostic-practical-card";
import { canAccessOnboarding } from "@/features/administration/utils/admin-authorization";

export const metadata: Metadata = {
  title:
    "Cohort Onboarding & Diagnostic Practical | Vedam School of Technology",
  description:
    "Complete developer environment setup and submit the initial diagnostic practical for the 180-day cohort.",
};

export default async function OnboardingPage() {
  const identity = await getDashboardIdentity();
  if (!identity) redirect("/login");
  const { user, authResult } = identity;

  if (!canAccessOnboarding(authResult)) {
    redirect("/access-denied");
  }

  const {
    membership,
    currentAttempt,
    diagnosticAttempts,
    activePathway,
    onboardingSteps,
    stepCompletions,
    error,
  } = await getStudentOnboarding(user.id);

  const completedStepIds = stepCompletions.map((c) => c.step_id);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold tracking-wider text-primary uppercase">
            Cohort · Onboarding
          </span>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Onboarding &amp; Diagnostic
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Days 0–14: Complete your local developer workstation setup and
            submit the baseline practical to determine your readiness pathway.
          </p>
        </div>

        {membership && (
          <div className="flex items-center gap-2 rounded-full border border-[#d9c7f0] bg-[#f5ebff] px-4 py-2 text-xs">
            <span className="font-semibold text-[#530e99]">
              {membership.cohort_name} ({membership.cohort_code})
            </span>
            <span className="text-[#530e99]/40">&bull;</span>
            <span className="text-[#530e99]">
              AY {membership.academic_year}
            </span>
            <span className="inline-flex items-center rounded-full bg-[#e3f6e8] px-2.5 py-0.5 font-semibold text-[#166534] capitalize">
              {membership.status}
            </span>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          {error}
        </div>
      )}

      {!membership ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
              <div>
                <h3 className="font-heading text-base font-semibold text-amber-900">
                  Cohort Enrolment Required
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-amber-800">
                  Active cohort membership is required to record diagnostic
                  practical submissions and receive an official readiness
                  pathway assignment. If you have submitted an application,
                  please await admissions review.
                </p>
                <div className="mt-4 flex items-center gap-3">
                  <Link
                    href="/apply"
                    className="inline-flex items-center rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                  >
                    View Application Status
                  </Link>
                  <Link
                    href="/welcome"
                    className="text-xs font-medium text-amber-900 underline hover:text-amber-950"
                  >
                    Return to Welcome
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Developer workstation checklist can still be previewed */}
          <div className="space-y-4">
            <h2 className="font-heading text-lg font-semibold text-foreground">
              Workstation Setup Preview
            </h2>
            <p className="text-xs text-muted-foreground">
              You may review and verify the recommended local development
              environment tooling ahead of enrolment.
            </p>
            <OnboardingChecklist
              membershipId={null}
              steps={onboardingSteps}
              initialCompletedStepIds={[]}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Developer Workstation Checklist */}
          <section aria-labelledby="checklist-heading">
            <h2
              id="checklist-heading"
              className="mb-4 font-heading text-lg font-semibold text-foreground"
            >
              1. Local Developer Workstation Verification
            </h2>
            <OnboardingChecklist
              membershipId={membership.id}
              steps={onboardingSteps}
              initialCompletedStepIds={completedStepIds}
            />
          </section>

          {/* Initial Diagnostic Practical Card */}
          <section aria-labelledby="diagnostic-heading">
            <h2
              id="diagnostic-heading"
              className="mb-4 font-heading text-lg font-semibold text-foreground"
            >
              2. Initial Diagnostic Practical & Readiness Pathway
            </h2>
            <DiagnosticPracticalCard
              membershipId={membership.id}
              initialAttempt={currentAttempt}
              allAttempts={diagnosticAttempts}
              activePathway={activePathway}
            />
          </section>
        </div>
      )}
    </div>
  );
}
