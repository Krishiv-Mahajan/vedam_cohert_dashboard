import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import {
  canAccessMentor,
  canManagePlacements,
} from "@/features/administration/utils/admin-authorization";
import { ErrorState } from "@/components/shared";
import { getMentorPodBlockers } from "@/features/mentorship/queries/get-mentor-pod-blockers";
import { MentorBlockersWorkspace } from "@/features/mentorship/components/mentor-blockers-workspace";

export const metadata: Metadata = {
  title: "Pod Blocker Triage | Vedam School of Technology",
  description:
    "Triage, resolve, and escalate learner blockers in your supervised pods.",
};

export default async function MentorPodBlockersPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/work/pod-blockers");
  }
  const { authResult: auth } = identity;

  if (auth.error) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Authorization Verification Failed"
          message="A temporary error occurred while verifying your staff grants."
        />
      </main>
    );
  }

  if (!canAccessMentor(auth) && !canManagePlacements(auth)) {
    redirect("/access-denied");
  }

  const data = await getMentorPodBlockers();
  if (!data) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Unable to Load Pod Blockers"
          message="Could not retrieve blockers for your supervised pods."
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <MentorBlockersWorkspace data={data} />
    </main>
  );
}
