import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { getAlumniStatus, AlumniDashboard } from "@/features/portfolio";
import { canAccessAlumni } from "@/features/administration";

export const metadata: Metadata = {
  title: "Alumni & Continuing Community (F35) | Vedam School of Technology",
  description:
    "Review your graduation credential, historic portfolio, lifetime XP, and published alumni terms.",
};

export default async function AlumniPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Enforce learner / alumni eligibility: requires student cohort membership
  const authResult = await getUserAuthorization(supabase, user.id);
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
