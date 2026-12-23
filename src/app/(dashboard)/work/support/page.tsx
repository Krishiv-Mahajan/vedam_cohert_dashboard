import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canManageSupport } from "@/features/administration/utils/admin-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { getSupportDesk, SupportDeskWorkspace } from "@/features/mentorship";

export const metadata: Metadata = {
  title: "Confidential Support Desk (W14 / F10) | Vedam Cohort Dashboard",
  description:
    "Welfare & Governance desk for confidential support cases and clean deadline accommodations.",
};

/**
 * W14 Confidential Support & Welfare Desk.
 * Strictly restricted to global Governance / Platform Admin welfare officers (`canManageSupport`).
 * Mentors (MEN), Track Leads (TRL), Curriculum Leads (CUR), and Students (STU) receive 403 AccessDeniedState.
 */
export default async function SupportDeskPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?returnTo=/work/support");
  }

  const auth = await getUserAuthorization(supabase, user.id);

  if (auth.error) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Authorization Verification Failed"
          message="A temporary error occurred while verifying your welfare officer grants."
        />
      </main>
    );
  }

  if (!canManageSupport(auth)) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <AccessDeniedState
          title="Confidential Support Desk Restricted (W14)"
          message="Access to the Confidential Support & Welfare Desk is strictly restricted to authorized Governance and Platform Admin welfare officers. Mentors, Track Leads, Curriculum Leads, and Students are not permitted to view confidential cases."
        />
      </main>
    );
  }

  const data = await getSupportDesk();
  if (!data) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <ErrorState
          title="Support Desk Unavailable"
          message="Unable to load confidential support cases right now."
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <SupportDeskWorkspace data={data} />
    </main>
  );
}
