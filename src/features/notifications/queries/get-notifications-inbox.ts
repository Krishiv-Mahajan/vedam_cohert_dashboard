import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  NotificationInboxItem,
  NotificationsInboxData,
} from "../types/notifications";

interface RawRecipientRow {
  id: string;
  notification_id: string;
  read_at: string | null;
  created_at: string;
  notification: {
    id: string;
    title: string;
    neutral_preview: string;
    body: string | null;
    category: string;
    sensitivity: "normal" | "confidential";
    deep_link: string | null;
    created_at: string;
  } | null;
}

export async function getNotificationsInbox(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{ data: NotificationsInboxData | null; error: string | null }> {
  const [{ data: rows, error }, { data: d09Row }] = await Promise.all([
    supabase
      .from("notification_recipients")
      .select(
        `
        id,
        notification_id,
        read_at,
        created_at,
        notification:notifications (
          id,
          title,
          neutral_preview,
          body,
          category,
          sensitivity,
          deep_link,
          created_at
        )
      `,
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("policy_decisions")
      .select("status")
      .eq("code", "D09")
      .maybeSingle(),
  ]);

  if (error) {
    return {
      data: null,
      error: error.message || "Failed to load notifications.",
    };
  }

  const typedRows = (rows ?? []) as unknown as RawRecipientRow[];
  const items: NotificationInboxItem[] = [];
  let unreadCount = 0;

  for (const row of typedRows) {
    if (!row.notification) continue;
    if (!row.read_at) {
      unreadCount += 1;
    }
    items.push({
      recipientId: row.id,
      notificationId: row.notification.id,
      title: row.notification.title,
      neutralPreview:
        row.notification.sensitivity === "confidential"
          ? "[Confidential notification]"
          : row.notification.neutral_preview,
      body:
        row.notification.sensitivity === "confidential"
          ? null
          : row.notification.body,
      category: row.notification.category,
      sensitivity: row.notification.sensitivity,
      deepLink: row.notification.deep_link,
      readAt: row.read_at,
      createdAt: row.notification.created_at || row.created_at,
    });
  }

  return {
    data: {
      items,
      unreadCount,
      isD09Resolved: d09Row?.status === "resolved",
    },
    error: null,
  };
}
