import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canDispatchNotifications } from "@/features/administration/utils/admin-authorization";
import { AccessDeniedState, ErrorState } from "@/components/shared";
import {
  getNotificationDispatchDesk,
  NotificationDispatchDesk,
} from "@/features/notifications";

export const metadata: Metadata = {
  title: "Announcements & Dispatch (A05) | Vedam School of Technology",
  description:
    "Compose and dispatch targeted in-app notifications to cohort, track, pod, or staff audiences.",
};

export default async function AdminNotificationsPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login?returnTo=/admin/notifications");
  }

  const auth = await getUserAuthorization(supabase, user.id);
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
