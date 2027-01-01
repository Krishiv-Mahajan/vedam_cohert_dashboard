import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { StudentDashboardWorkspace } from "@/features/learning/components/student-dashboard-workspace";
import { getStudentLearningOverview } from "@/features/learning/queries/get-student-learning-overview";

export const metadata: Metadata = {
  title: "Student Learning Dashboard | Vedam Cohort",
  description:
    "Follow your 180-day curriculum roadmap, current phase, daily focus missions, and scheduled workshop sessions.",
};

export default async function StudentDashboardPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app");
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
    <div className="min-h-[calc(100vh-4rem)] pb-12">
      <StudentDashboardWorkspace overview={overview} />
    </div>
  );
}
