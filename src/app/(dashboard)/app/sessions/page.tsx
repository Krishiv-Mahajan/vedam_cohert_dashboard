import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState, EmptyState } from "@/components/shared";
import { StudentSessionsWorkspace } from "@/features/learning/components/student-sessions-workspace";
import { getStudentSessionsIndex } from "@/features/learning/queries/get-student-sessions-index";

export const metadata: Metadata = {
  title: "Session Calendar | Vedam School of Technology",
  description:
    "Follow your 26 cohort masterclasses, systems workshops, and asynchronous learning materials.",
};

export default async function SessionsCalendarPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app/sessions");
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
          message="The cohort session calendar is reserved for active enrolled members of the Vedam cohort."
        />
      </main>
    );
  }

  const { data: sessionsData, error: sessionsError } =
    await getStudentSessionsIndex(supabase, user.id);

  if (sessionsError === "no_active_membership") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="No active cohort membership found"
          message="Your account is not currently associated with an active cohort intake. If you recently applied, check your admissions status."
        />
      </main>
    );
  }

  if (sessionsError || !sessionsData) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to load session calendar"
          message="A temporary error occurred while retrieving your session schedule. Please refresh the page to retry."
        />
      </main>
    );
  }

  if (sessionsData.totalSessionsCount === 0) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <EmptyState
          title="No sessions scheduled yet"
          description="Cohort sessions will appear here once scheduled by your curriculum and track leads."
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
      <StudentSessionsWorkspace data={sessionsData} />
    </main>
  );
}
