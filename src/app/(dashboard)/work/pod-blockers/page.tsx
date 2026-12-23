import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import {
  canAccessMentor,
  canManagePlacements,
} from "@/features/administration/utils/admin-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  getMentorPodBlockers,
  MentorBlockersWorkspace,
} from "@/features/mentorship";

export const metadata: Metadata = {
  title: "Pod Blocker Triage (F09) | Vedam Cohort Dashboard",
  description:
    "Triage, resolve, and escalate learner blockers in your supervised pods.",
};

export default async function MentorPodBlockersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/work/pod-blockers");
  }

  const auth = await getUserAuthorization(supabase, user.id);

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
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          title="Pod Blocker Triage Restricted"
          message="Access to Pod Blocker Triage is restricted to Pod Mentors, Track Leads, Curriculum Leads, and Governance staff."
        />
      </main>
    );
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
