import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { getNotificationsInbox } from "@/features/notifications/queries/get-notifications-inbox";
import { NotificationsInbox } from "@/features/notifications/components/notifications-inbox";

export const metadata: Metadata = {
  title: "Notifications (X01) | Vedam School of Technology",
  description:
    "View your in-app notifications for missions, pod updates, rewards, and cohort announcements.",
};

export default async function NotificationsPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/notifications");
  }
  const { user, authResult: auth, supabase } = identity;
  if (!auth.isAuthorized) {
    return (
      <AccessDeniedState
        title="Notifications Unavailable"
        message="You must be an active cohort member or authorized staff to view notifications."
      />
    );
  }

  const { data, error } = await getNotificationsInbox(supabase, user.id);
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to Load Notifications"
        message={error ?? "An unexpected error occurred."}
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <NotificationsInbox initialData={data} />
    </div>
  );
}
