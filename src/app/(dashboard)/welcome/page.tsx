import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessProgrammeHealth } from "@/features/administration";

export const metadata: Metadata = {
  title: "Welcome | Vedam School of Technology",
  description: "Welcome to Vedam Cohort Dashboard",
};

export default async function WelcomePage() {
  const supabase = await createClient();

  // 1. Server-Side Authentication Verification
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login");
  }

  // 2. Server-Side Authorization Verification (defense-in-depth behind DashboardLayout)
  const authResult = await getUserAuthorization(supabase, user.id);

  if (authResult.error) {
    redirect("/login?error=not_registered");
  }

  if (!authResult.isAuthorized) {
    redirect("/access-denied");
  }

  // 3. User Display Name from Authenticated Identity
  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Member";

  // Role status badge description
  const roleDescription = authResult.isStaff
    ? `Vedam Staff · ${(authResult.activeRoles[0]?.role || "operations").replace(/_/g, " ").toUpperCase()}`
    : "Vedam Software Cohort (Student)";

  return (
    <div className="flex flex-1 flex-col py-8 sm:py-12">
      {/* Main Welcome Container */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 sm:px-6">
        <div className="w-full rounded-3xl border border-border/80 bg-card p-8 shadow-xs sm:p-12">
          {/* Status Chip */}
          <div className="mb-6 flex">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {authResult.isStaff
                ? "Authorized Staff · Vedam"
                : "Authenticated Student · Vedam Cohort"}
            </span>
          </div>

          {/* Heading */}
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Welcome to Vedam, {displayName}!
          </h1>

          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            You are successfully authenticated and authorized. Your cohort
            environment is ready.
          </p>

          {/* Summary Details */}
          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/60 bg-muted/50 p-5">
              <span className="text-xs font-medium text-muted-foreground">
                Account Email
              </span>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {user.email}
              </p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-muted/50 p-5">
              <span className="text-xs font-medium text-muted-foreground">
                Enrolled Program / Role
              </span>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {roleDescription}
              </p>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
            <a
              href="/settings/profile"
              className="inline-flex w-full items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-primary/90 sm:w-auto"
            >
              Manage Account & Identity (X02) &rarr;
            </a>

            {canAccessProgrammeHealth(authResult) && (
              <a
                href="/reporting"
                className="inline-flex w-full items-center justify-center rounded-xl border border-primary/30 bg-primary/10 px-5 py-2.5 text-sm font-semibold text-primary shadow-xs transition-colors hover:bg-primary/20 sm:w-auto"
              >
                Programme Health Reporting (F29 / W01 / A03) &rarr;
              </a>
            )}
          </div>

          {/* Notification Note */}
          <div className="mt-6 rounded-2xl border border-primary/20 bg-primary/5 p-4">
            <p className="text-xs leading-relaxed text-primary">
              <strong>Notice:</strong> This is the onboarding landing surface
              for authenticated and authorized sessions. Full student learning
              tracks, missions, and pod spaces will connect directly to this
              authenticated session as those feature modules are brought online.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
