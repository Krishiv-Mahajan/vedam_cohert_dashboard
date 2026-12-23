import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  RoadmapWorkspace,
  getStudentRoadmap,
  getLearningDiagnostics,
} from "@/features/learning";

export const metadata: Metadata = {
  title: "180-Day Curriculum Roadmap (S02 / F05) | Vedam Cohort",
  description:
    "Explore the complete 180-day software cohort timeline, 4 curriculum phases, scheduled workshop sessions, and primary track missions.",
};

export default async function StudentRoadmapPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/app/roadmap");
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
          message="The 180-day curriculum roadmap is reserved for active enrolled members of the Vedam cohort."
        />
      </main>
    );
  }

  const { data: roadmap, error: roadmapError } = await getStudentRoadmap(
    supabase,
    user.id,
  );

  if (roadmapError === "no_active_membership") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <AccessDeniedState
          title="No active cohort membership found"
          message="Your account is not currently associated with an active or paused cohort intake."
        />
      </main>
    );
  }

  if (roadmapError || !roadmap) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Unable to load curriculum roadmap"
          message="A temporary error occurred while retrieving the 180-day curriculum schedule. Please refresh the page to retry."
        />
      </main>
    );
  }

  const { data: diagnostics } = await getLearningDiagnostics(
    supabase,
    roadmap.membershipId,
  );

  return (
    <main className="min-h-[calc(100vh-4rem)] pb-12">
      <RoadmapWorkspace roadmap={roadmap} diagnostics={diagnostics} />
    </main>
  );
}
