import React from "react";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import {
  DashboardHeader,
  DashboardRail,
  PublicFooter,
  resolveNavigation,
  toClientNavigation,
} from "@/components/layout";

/**
 * Shared Protected Server Layout for all dashboard routes.
 * Enforces server-side authentication and authorization boundaries before
 * any dashboard child page or component renders.
 *
 * Rules:
 * - Unauthenticated users are redirected to /login.
 * - Authenticated users without valid cohort membership or active staff grant
 *   are redirected to /access-denied.
 * - Active students and permitted human staff are granted access.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await getDashboardIdentity();
  if (!identity) redirect("/login");
  const { user, authResult, supabase } = identity;

  if (authResult.error) {
    // Database query failure: redirect safely without exposing internal details
    redirect("/login?error=not_registered");
  }

  if (!authResult.isAuthorized) {
    // Authenticated via Google, but has no valid student membership or active staff role
    redirect("/access-denied");
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Member";

  // Derive granular, scope-aware navigation model from user authorization
  const navigationModel = toClientNavigation(resolveNavigation(authResult));

  // Query live unread notification count for header bell
  const { count: unreadCount } = await supabase
    .from("notification_recipients")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .is("read_at", null);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground antialiased selection:bg-primary/15 selection:text-primary">
      <DashboardHeader
        user={{
          email: user.email,
          displayName,
        }}
        navigationModel={navigationModel}
        isStaff={authResult.isStaff}
        isStudent={authResult.isStudent}
        roleDescription={navigationModel.roleBadge.label}
        unreadNotificationCount={unreadCount ?? 0}
      />
      <div className="flex flex-1">
        <DashboardRail navigationModel={navigationModel} />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      <PublicFooter />
    </div>
  );
}
