import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import {
  canAccessMentor,
  canAccessCohortLead,
} from "@/features/administration/utils/admin-authorization";
import { getMentorReviewQueue } from "@/features/learning/queries/get-mentor-review-queue";
import { MentorReviewWorkspace } from "@/features/learning/components/mentor-review-workspace";

export const metadata: Metadata = {
  title: "Mentor Learning Review Workspace | Vedam School of Technology",
  description:
    "Review and provide actionable feedback on learning mission submissions from your assigned pods.",
};

export default async function MentorReviewsPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/work/reviews");
  }
  const { authResult, supabase } = identity;
  const isAuthorized =
    authResult.isAuthorized &&
    authResult.isStaff &&
    (canAccessMentor(authResult) ||
      canAccessCohortLead(authResult) ||
      (authResult.activeRoles || []).some(
        (r) => r.role === "track_lead" || r.role === "curriculum_lead",
      ));

  if (!isAuthorized) {
    redirect("/access-denied");
  }

  const { data: queue, error } = await getMentorReviewQueue(supabase);

  if (error) {
    console.error("[MentorReviewsPage Query Error]", error);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <MentorReviewWorkspace initialQueue={queue} />
    </main>
  );
}
