import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { getStudentPodWorkspace } from "@/features/mentorship/queries/get-student-pod-workspace";
import { StudentPodWorkspace } from "@/features/mentorship/components/student-pod-workspace";

export const metadata: Metadata = {
  title: "My Pod & Blocker Tracker | Vedam School of Technology",
  description:
    "View your assigned pod, peer roster, pod mentor, and track technical blockers.",
};

export default async function StudentPodPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app/pod");
  }
  const { authResult: auth } = identity;

  if (auth.error) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Unable to verify membership"
          message="A temporary error occurred while verifying your cohort membership."
        />
      </main>
    );
  }

  const isEnrolled = (auth.cohortMemberships || []).some(
    (m) => m.status === "active" || m.status === "paused",
  );

  if (!isEnrolled) {
    if (auth.isStaff) {
      redirect("/access-denied");
    }
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          title="Student Pod Access Required"
          message="My Pod is available only to enrolled cohort students."
        />
      </main>
    );
  }

  const workspaceData = await getStudentPodWorkspace();
  if (!workspaceData) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Pod Workspace Unavailable"
          message="Unable to load your pod workspace right now. Please refresh to try again."
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <StudentPodWorkspace data={workspaceData} />
    </main>
  );
}
