import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  getStudentOnboarding,
  OnboardingChecklist,
  DiagnosticPracticalCard,
  getUserAuthorization,
} from "@/features/identity";
import { canAccessOnboarding } from "@/features/administration";

export const metadata: Metadata = {
  title:
    "Cohort Onboarding & Diagnostic Practical | Vedam School of Technology",
  description:
    "Complete developer environment setup and submit the initial diagnostic practical for the 180-day cohort.",
};

export default async function OnboardingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Enforce learner onboarding eligibility: active or paused cohort student required
  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessOnboarding(authResult)) {
    redirect("/access-denied");
  }

  const {
    membership,
    currentAttempt,
    diagnosticAttempts,
    activePathway,
    error,
  } = await getStudentOnboarding(user.id);

  return (
    <div className="py-8 sm:py-10">
      {/* Main Content */}
      <main className="mx-auto max-w-5xl space-y-8 px-4 sm:px-6 lg:px-8">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Cohort Onboarding & Diagnostic
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Days 0–14: Complete your local developer workstation setup and
                submit the baseline practical to determine your readiness
                pathway.
              </p>
            </div>

            {membership && (
              <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2 text-xs">
                <span className="font-semibold text-primary">
                  {membership.cohort_name} ({membership.cohort_code})
                </span>
                <span className="text-primary/40">&bull;</span>
                <span className="text-muted-foreground">
                  AY {membership.academic_year}
                </span>
                <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800 capitalize">
                  {membership.status}
                </span>
              </div>
            )}
          </div>
        </div>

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
              <OnboardingChecklist />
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
              <OnboardingChecklist />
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
      </main>
    </div>
  );
}
