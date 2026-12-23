import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  StudentDashboardWorkspace,
  getStudentLearningOverview,
} from "@/features/learning";

export const metadata: Metadata = {
  title: "Student Learning Dashboard (S01 / F05) | Vedam Cohort",
  description:
    "Follow your 180-day curriculum roadmap, current phase, daily focus missions, and scheduled workshop sessions.",
};

export default async function StudentDashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app");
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
          message="The student learning dashboard is reserved for active enrolled members of the Vedam cohort."
        />
      </main>
    );
  }

  const { data: overview, error: learningError } =
    await getStudentLearningOverview(supabase, user.id);

  if (learningError === "no_active_membership") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="No active cohort membership found"
          message="Your account is not currently associated with an active or paused cohort intake. If you recently applied, check your admissions status."
        />
      </main>
    );
  }

  if (learningError || !overview) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to load learning dashboard"
          message="A temporary error occurred while retrieving your curriculum progress. Please refresh the page to retry."
        />
      </main>
    );
  }

  return (
    <main className="min-h-[calc(100vh-4rem)] pb-12">
      <StudentDashboardWorkspace overview={overview} />
    </main>
  );
}
