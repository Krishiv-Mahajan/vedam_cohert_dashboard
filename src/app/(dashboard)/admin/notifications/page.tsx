import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboardIdentity } from "@/features/identity/queries/get-dashboard-identity";
import { canDispatchNotifications } from "@/features/administration/utils/admin-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import { getNotificationDispatchDesk } from "@/features/notifications/queries/get-notification-dispatch-desk";
import { NotificationDispatchDesk } from "@/features/notifications/components/notification-dispatch-desk";

export const metadata: Metadata = {
  title: "Announcements & Dispatch (A05) | Vedam School of Technology",
  description:
    "Compose and dispatch targeted in-app notifications to cohort, track, pod, or staff audiences.",
};

export default async function AdminNotificationsPage() {
  const identity = await getDashboardIdentity();
  if (!identity) {
    redirect("/login?returnTo=/admin/notifications");
  }
  const { authResult: auth, supabase } = identity;
  if (!canDispatchNotifications(auth)) {
    return (
      <AccessDeniedState
        title="Announcement Dispatch Restricted"
        message="Only Community Publishers (COM), Governance (GOV), or Platform Admins (SYS) can dispatch cohort notifications."
      />
    );
  }

  const { data, error } = await getNotificationDispatchDesk(supabase);
  if (error || !data) {
    return (
      <ErrorState
        title="Unable to Load Announcement Dispatch Desk"
        message={error ?? "An unexpected error occurred."}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <NotificationDispatchDesk initialData={data} />
    </div>
  );
}
