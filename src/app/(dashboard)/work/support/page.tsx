import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { canManageSupport } from "@/features/administration/utils/admin-authorization";
import { ErrorState } from "@/components/shared";
import { getSupportDesk } from "@/features/mentorship/queries/get-support-desk";
import { SupportDeskWorkspace } from "@/features/mentorship/components/support-desk-workspace";

export const metadata: Metadata = {
  title: "Confidential Support Desk | Vedam School of Technology",
  description:
    "Welfare & Governance desk for confidential support cases and clean deadline accommodations.",
};

/**
 * W14 Confidential Support & Welfare Desk.
 * Strictly restricted to global Governance / Platform Admin welfare officers (`canManageSupport`).
 * Mentors (MEN), Track Leads (TRL), Curriculum Leads (CUR), and Students (STU) receive 403 AccessDeniedState.
 */
export default async function SupportDeskPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/work/support");
  }
  const { authResult: auth } = identity;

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
    redirect("/access-denied");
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
