import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { getAlumniStatus } from "@/features/portfolio/queries/get-alumni-status";
import { AlumniDashboard } from "@/features/portfolio/components/alumni-dashboard";
import { canAccessAlumni } from "@/features/administration/utils/admin-authorization";

export const metadata: Metadata = {
  title: "Alumni & Continuing Community (F35) | Vedam School of Technology",
  description:
    "Review your graduation credential, historic portfolio, lifetime XP, and published alumni terms.",
};

export default async function AlumniPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login");
  }
  const { user, authResult } = identity;
  if (!canAccessAlumni(authResult)) {
    redirect("/access-denied");
  }

  const alumniData = await getAlumniStatus(user.id);

  return (
    <div className="py-6 sm:py-8">
      {/* Main Container */}
      <main className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <AlumniDashboard
          initialData={alumniData}
          userEmail={user.email || ""}
        />
      </main>
    </div>
  );
}
