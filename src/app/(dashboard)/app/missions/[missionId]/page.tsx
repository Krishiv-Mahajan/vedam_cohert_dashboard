import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getStudentMissionDetail } from "@/features/learning/queries/get-student-mission-detail";
import { MissionDetailWorkspace } from "@/features/learning/components/mission-detail-workspace";
import { EmptyState } from "@/components/shared";

interface MissionPageProps {
  params: Promise<{
    missionId: string;
  }>;
}

export const metadata: Metadata = {
  title: "Mission Brief & Evidence Submission | Vedam School of Technology",
  description:
    "Follow daily mission instructions, submit learning artifacts, and view mentor feedback.",
};

export default async function MissionPage({ params }: MissionPageProps) {
  const { missionId } = await params;
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect(`/login?returnTo=/app/missions/${missionId}`);
  }
  const { user, supabase } = identity;

  const { data, error } = await getStudentMissionDetail(
    supabase,
    user.id,
    missionId,
  );

  if (error === "no_active_membership") {
    return (
      <EmptyState
        title="No Active Cohort Membership"
        description="You do not have an active cohort membership to view or submit this curriculum mission."
        action={
          <Link
            href="/welcome"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
          >
            Go to Overview
          </Link>
        }
      />
    );
  }

  if (error === "mission_not_found" || !data) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <MissionDetailWorkspace initialData={data} />
    </main>
  );
}
