import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  NotificationFilterTab,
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

export interface GetNotificationsInboxOptions {
  filter?: NotificationFilterTab;
  page?: number;
  pageSize?: number;
}

export async function getNotificationsInbox(
  supabase: SupabaseClient<Database>,
  userId: string,
  options: GetNotificationsInboxOptions = {},
): Promise<{ data: NotificationsInboxData | null; error: string | null }> {
  const filter: NotificationFilterTab = options.filter ?? "all";
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(50, Math.max(1, options.pageSize ?? 25));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let listQuery = supabase
    .from("notification_recipients")
    .select(
      `
      id,
      notification_id,
      read_at,
      created_at,
      notification:notifications!inner (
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
      { count: "exact" },
    )
    .eq("user_id", userId);

  if (filter === "unread") {
    listQuery = listQuery.is("read_at", null);
  } else if (filter !== "all") {
    listQuery = listQuery.eq("notification.category", filter);
  }

  const [
    { data: rows, count: totalCount, error },
    { count: unreadCount },
    { data: d09Row },
  ] = await Promise.all([
    listQuery.order("created_at", { ascending: false }).range(from, to),
    supabase
      .from("notification_recipients")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .is("read_at", null),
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

  for (const row of typedRows) {
    if (!row.notification) continue;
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
      unreadCount: unreadCount ?? 0,
      totalCount: totalCount ?? items.length,
      page,
      pageSize,
      activeFilter: filter,
      isD09Resolved: d09Row?.status === "resolved",
    },
    error: null,
  };
}
