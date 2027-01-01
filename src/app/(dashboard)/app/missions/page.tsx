import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState, EmptyState } from "@/components/shared";
import { StudentMissionsWorkspace } from "@/features/learning/components/student-missions-workspace";
import { getStudentMissionsIndex } from "@/features/learning/queries/get-student-missions-index";

export const metadata: Metadata = {
  title: "Curriculum Missions | Vedam School of Technology",
  description:
    "Follow daily learning missions, submit solution evidence, and track mentor evaluations.",
};

interface MissionsIndexPageProps {
  searchParams?: Promise<{ preview?: string }>;
}

export default async function MissionsIndexPage({
  searchParams,
}: MissionsIndexPageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const includeDrafts = resolvedParams.preview === "draft";

  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app/missions");
  }
  const { user, authResult: auth, supabase } = identity;

  if (auth.error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to verify cohort authorization"
          message="A temporary error occurred while checking your enrolled cohort access. Please refresh to try again."
        />
      </main>
    );
  }

  if (!auth.isStudent && auth.isStaff) {
    redirect("/access-denied");
  }

  if (!auth.isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="Cohort enrolment required"
          message="Curriculum missions are reserved for active enrolled members of the Vedam cohort."
        />
      </main>
    );
  }

  const { data: missionsData, error: missionsError } =
    await getStudentMissionsIndex(supabase, user.id, { includeDrafts });

  if (missionsError === "no_active_membership") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="No active cohort membership found"
          message="Your account is not currently associated with an active cohort intake. If you recently applied, check your admissions status."
        />
      </main>
    );
  }

  if (missionsError || !missionsData) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to load curriculum missions"
          message="A temporary error occurred while retrieving your mission list. Please refresh the page to retry."
        />
      </main>
    );
  }

  if (missionsData.totalMissionsCount === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <EmptyState
          title="No missions published yet"
          description="Curriculum missions will appear here once published by your cohort and track leads."
          action={
            <Link
              href="/app"
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
            >
              Back to Dashboard
            </Link>
          }
        />
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] pb-12">
      <StudentMissionsWorkspace data={missionsData} />
    </main>
  );
}
