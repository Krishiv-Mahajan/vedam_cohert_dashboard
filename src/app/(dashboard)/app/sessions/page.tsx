import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState, EmptyState } from "@/components/shared";
import {
  StudentSessionsWorkspace,
  getStudentSessionsIndex,
} from "@/features/learning";

export const metadata: Metadata = {
  title: "Session Calendar (S04 / F05) | Vedam School of Technology",
  description:
    "Follow your 26 cohort masterclasses, systems workshops, and asynchronous learning materials.",
};

export default async function SessionsCalendarPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/sessions");
  }

  const auth = await getUserAuthorization(supabase, user.id);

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
            <a
              href="/app"
              className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
            >
              Back to Dashboard
            </a>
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
