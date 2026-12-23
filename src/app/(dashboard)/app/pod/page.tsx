import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  getStudentPodWorkspace,
  StudentPodWorkspace,
} from "@/features/mentorship";

export const metadata: Metadata = {
  title: "My Pod & Blocker Tracker (S07 / F09) | Vedam Cohort Dashboard",
  description:
    "View your assigned pod, peer roster, pod mentor, and track technical blockers.",
};

export default async function StudentPodPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/pod");
  }

  const auth = await getUserAuthorization(supabase, user.id);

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
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          title="Student Pod Access Required"
          message="My Pod (S07) is available only to enrolled cohort students."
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
