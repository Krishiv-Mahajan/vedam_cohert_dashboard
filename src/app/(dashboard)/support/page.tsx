import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  getStudentSupportCases,
  StudentSupportPortal,
} from "@/features/mentorship";

export const metadata: Metadata = {
  title: "Confidential Support (X03 / F10) | Vedam Cohort Dashboard",
  description:
    "Submit confidential welfare support or deadline accommodation requests and view safe status updates.",
};

export default async function StudentSupportPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/support");
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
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
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          title="Student Support Portal Restricted"
          message="Confidential Support (X03) is available only to enrolled cohort students."
        />
      </main>
    );
  }

  const data = await getStudentSupportCases();
  if (!data) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Support Portal Unavailable"
          message="Unable to load your support cases right now. Please refresh to try again."
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <StudentSupportPortal data={data} />
    </main>
  );
}
