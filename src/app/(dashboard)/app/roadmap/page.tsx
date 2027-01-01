import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { RoadmapWorkspace } from "@/features/learning/components/roadmap-workspace";
import { getStudentRoadmap } from "@/features/learning/queries/get-student-roadmap";
import { getLearningDiagnostics } from "@/features/learning/queries/get-learning-diagnostics";

export const metadata: Metadata = {
  title: "180-Day Curriculum Roadmap | Vedam Cohort",
  description:
    "Explore the complete 180-day software cohort timeline, 4 curriculum phases, scheduled workshop sessions, and primary track missions.",
};

export default async function StudentRoadmapPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/app/roadmap");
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
