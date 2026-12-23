import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/server";
import { getActiveCohorts } from "@/features/identity/queries/get-active-cohorts";
import { getApplicantApplication } from "@/features/identity/queries/get-applicant-application";
import { ApplicationForm } from "@/features/identity/components/application-form";
import { ApplicationStatusCard } from "@/features/identity/components/application-status-card";
import { ApplicantSignInButton } from "@/features/identity/components/applicant-sign-in-button";
import { getApplicationRosterEntry } from "@/features/identity/queries/get-application-roster-entry";
import { SignOutButton } from "@/features/identity/components/sign-out-button";

export const metadata: Metadata = {
  title: "Apply to Vedam Cohort | Vedam School of Technology",
  description:
    "Submit your admission application for the 180-day Vedam software cohort.",
};

export default async function ApplyPage() {
  const supabase = await createClient();

  const { data: submissionConsent } = await supabase
    .rpc("get_application_submission_consent")
    .maybeSingle();
  if (!submissionConsent) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
        <div className="max-w-md space-y-5 rounded-2xl border border-border bg-card p-8 text-center shadow-card">
          <h1 className="font-heading text-2xl font-semibold text-foreground">
            Vedam student pilot
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Existing Vedam students can sign in with the Google account on their
            approved roster. No application is required. If your account does
            not match, contact the programme team to review your cohort
            assignment.
          </p>
          <Link
            href="/login"
            className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors duration-120 hover:bg-[#5c0fb0]"
          >
            Sign in with Google
          </Link>
        </div>
      </main>
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If unauthenticated, present sign-in prompt
  if (!user) {
    return (
      <main className="flex min-h-screen w-full flex-col items-center justify-center bg-background px-4 py-12 text-foreground">
        <div className="w-full max-w-md rounded-2xl border border-border/80 bg-card p-8 text-center shadow-xs sm:p-10">
          <div className="mb-8 flex justify-center">
            <Image
              src="/brand/vedam-logo.png"
              alt="Vedam School of Technology"
              width={160}
              height={48}
              className="h-10 w-auto object-contain"
              priority
            />
          </div>

          <span className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            Admissions Open
          </span>

          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Apply to Vedam Cohort
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Sign in with your Google account to create, edit, and autosave your
            admission application for the upcoming software cohort.
          </p>

          <div className="mt-8 flex flex-col gap-3">
            <ApplicantSignInButton redirectTo="/apply" />
          </div>

          <div className="mt-6 border-t border-border/60 pt-4">
            <Link
              href="/login"
              className="text-xs font-medium text-primary hover:underline"
            >
              Already applied? View sign-in options &rarr;
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const [roster, cohortResult, applicationResult, consentResult] =
    await Promise.all([
      getApplicationRosterEntry(supabase, user.email),
      getActiveCohorts(),
      getApplicantApplication(user.id),
      supabase.rpc("get_application_submission_consent").maybeSingle(),
    ]);
  const { cohorts, error: cohortError } = cohortResult;
  const { application, history, error: appError } = applicationResult;
  const selectedCohort =
    cohorts.find((cohort) => cohort.id === application?.cohort_id) ||
    cohorts[0];
  const { entry } = roster;
  const allowedCohorts = entry
    ? cohorts
        .filter(
          (cohort) =>
            (!entry.cohort_id || cohort.id === entry.cohort_id) &&
            cohort.eligible_academic_years.includes(entry.academic_year),
        )
        .map((cohort) => ({
          ...cohort,
          eligible_academic_years: [entry.academic_year],
        }))
    : [];
  const mayEdit =
    !appError &&
    !!allowedCohorts.length &&
    (!application ||
      allowedCohorts.some((cohort) => cohort.id === application.cohort_id));

  return (
    <main className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        {/* Navigation & Header */}
        <div className="flex flex-col gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Image
              src="/brand/vedam-logo.png"
              alt="Vedam School of Technology"
              width={140}
              height={40}
              className="h-8 w-auto object-contain"
            />
            <span className="text-border">|</span>
            <span className="text-xs font-semibold tracking-wide text-primary uppercase">
              Admissions (P06)
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>Signed in as: {user.email}</span>
            <SignOutButton variant="outline" />
          </div>
        </div>

        {/* Page Title */}
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Cohort Admission Application
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Complete your admission details for the 180-day software development
            cohort. Drafts autosave continuously.
          </p>
        </div>

        {/* Global errors if any */}
        {(cohortError || appError) && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
            {cohortError || appError}
          </div>
        )}

        {/* Status Card & D07 Banner */}
        <ApplicationStatusCard
          application={application}
          history={history}
          cohortCode={
            selectedCohort
              ? `${selectedCohort.name} (${selectedCohort.code})`
              : "Cohort 01"
          }
        />

        {mayEdit ? (
          <ApplicationForm
            initialApplication={application}
            cohorts={allowedCohorts}
            applicantEmail={user.email}
            submissionConsent={consentResult.data}
          />
        ) : (
          <p className="rounded-xl border border-border bg-card p-4 text-sm">
            {roster.error || appError || cohortError
              ? "We could not check your application eligibility. Please try again."
              : "Your signed-in account is not eligible to edit an application for an available cohort. Use your registered account or contact admissions."}
          </p>
        )}
      </div>
    </main>
  );
}
