import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getStudentSessionDetail } from "@/features/learning/queries/get-student-session-detail";
import { SessionDetailWorkspace } from "@/features/learning/components/session-detail-workspace";
import { EmptyState } from "@/components/shared";

interface SessionDetailPageProps {
  params: Promise<{
    sessionId: string;
  }>;
}

export const metadata: Metadata = {
  title: "Session Brief & Resources (S05) | Vedam School of Technology",
  description:
    "View cohort session objectives, public speaker bios, workshop templates, and asynchronous recordings.",
};

export default async function SessionDetailPage({
  params,
}: SessionDetailPageProps) {
  const { sessionId } = await params;
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect(`/login?returnTo=/app/sessions/${sessionId}`);
  }
  const { user, supabase } = identity;

  const { data, error } = await getStudentSessionDetail(
    supabase,
    user.id,
    sessionId,
  );

  if (error === "no_active_membership") {
    return (
      <EmptyState
        title="No Active Cohort Membership"
        description="You do not have an active cohort membership to view this curriculum session."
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

  if (error === "session_not_accessible") {
    return (
      <EmptyState
        title="Session Outside Primary Track"
        description="This session belongs to a different track in the cohort and is not part of your active curriculum syllabus."
        action={
          <Link
            href="/app/sessions"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90"
          >
            Back to Sessions
          </Link>
        }
      />
    );
  }

  if (error === "session_not_found" || !data) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <SessionDetailWorkspace initialData={data} />
    </main>
  );
}
