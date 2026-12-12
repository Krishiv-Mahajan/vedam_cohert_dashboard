"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canDispatchNotifications } from "@/features/administration/utils/admin-authorization";
import { getNotificationsInbox } from "../queries/get-notifications-inbox";
import type {
  DispatchAudienceType,
  NotificationCategory,
  NotificationFilterTab,
  NotificationsInboxData,
} from "../types/notifications";

export interface ActionResult {
  success: boolean;
  error?: string;
  recipientCount?: number;
}

const SAME_ORIGIN_DEEP_LINK_REGEX = /^\/([^/\\]|$)/;

function isValidSameOriginDeepLink(value: string): boolean {
  return SAME_ORIGIN_DEEP_LINK_REGEX.test(value);
}

export async function fetchNotificationsPage(
  filter: NotificationFilterTab,
  page: number,
  pageSize = 25,
): Promise<{ data: NotificationsInboxData | null; error: string | null }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: "You must be signed in." };
  }

  return getNotificationsInbox(supabase, user.id, { filter, page, pageSize });
}

export async function markNotificationRead(
  recipientId: string,
): Promise<ActionResult> {
  if (!recipientId || !recipientId.trim()) {
    return { success: false, error: "Invalid notification recipient ID." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "You must be signed in." };
  }

  const { data: updated, error } = await supabase
    .from("notification_recipients")
    .update({ read_at: new Date().toISOString() })
    .eq("id", recipientId)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    return {
      success: false,
      error: error.message || "Failed to mark notification as read.",
    };
  }

  if (!updated) {
    return {
      success: false,
      error:
        "Notification not found or you do not have permission to update it.",
    };
  }

  revalidatePath("/notifications");
  return { success: true };
}

export async function markAllNotificationsRead(): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "You must be signed in." };
  }

  const { error } = await supabase
    .from("notification_recipients")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("read_at", null);

  if (error) {
    return {
      success: false,
      error: error.message || "Failed to mark all notifications as read.",
    };
  }

  revalidatePath("/notifications");
  return { success: true };
}

export interface DispatchNotificationInput {
  title: string;
  body: string;
  category: NotificationCategory;
  audienceType: DispatchAudienceType;
  requestId: string;
  cohortId?: string | null;
  trackId?: string | null;
  podId?: string | null;
  deepLink?: string | null;
}

const VALID_CATEGORIES: NotificationCategory[] = [
  "learning",
  "track_pod",
  "rewards",
  "announcement",
];

const VALID_AUDIENCES: DispatchAudienceType[] = [
  "all_enrolled",
  "track",
  "pod",
  "staff",
];

export async function dispatchNotification(
  input: DispatchNotificationInput,
): Promise<ActionResult> {
  const title = input.title?.trim() ?? "";
  const body = input.body?.trim() ?? "";
  const deepLink = input.deepLink?.trim() || null;
  const requestId = input.requestId?.trim() ?? "";

  if (!requestId) {
    return {
      success: false,
      error: "Missing idempotency requestId.",
    };
  }

  if (title.length < 1 || title.length > 200) {
    return {
      success: false,
      error: "Title must be between 1 and 200 characters.",
    };
  }

  if (body.length < 1 || body.length > 5000) {
    return {
      success: false,
      error: "Message body must be between 1 and 5000 characters.",
    };
  }

  if (!VALID_CATEGORIES.includes(input.category)) {
    return { success: false, error: "Invalid notification category." };
  }

  if (!VALID_AUDIENCES.includes(input.audienceType)) {
    return { success: false, error: "Invalid target audience." };
  }

  if (input.audienceType === "all_enrolled" && !input.cohortId) {
    return { success: false, error: "Please select a target cohort." };
  }

  if (input.audienceType === "track" && (!input.cohortId || !input.trackId)) {
    return {
      success: false,
      error: "Please select both a target cohort and track.",
    };
  }

  if (input.audienceType === "pod" && !input.podId) {
    return { success: false, error: "Please select a target pod." };
  }

  if (deepLink !== null && !isValidSameOriginDeepLink(deepLink)) {
    return {
      success: false,
      error:
        "Optional deep link must be a strict same-origin path starting with a single '/'.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "You must be signed in." };
  }

  const auth = await getUserAuthorization(supabase, user.id);
  if (!canDispatchNotifications(auth)) {
    return {
      success: false,
      error: "You do not have permission to dispatch announcements.",
    };
  }

  // Call SECURITY DEFINER RPC (strictly in_app delivery; external email gated on D09)
  type DispatchRpc = (
    fn: "dispatch_notification",
    args: {
      p_title: string;
      p_body: string;
      p_category: string;
      p_audience_type: string;
      p_request_id: string;
      p_cohort_id: string | null;
      p_track_id: string | null;
      p_pod_id: string | null;
      p_deep_link: string | null;
    },
  ) => Promise<{ data: unknown; error: { message?: string } | null }>;

  const { data, error: rpcError } = await (
    supabase.rpc as unknown as DispatchRpc
  )("dispatch_notification", {
    p_title: title,
    p_body: body,
    p_category: input.category,
    p_audience_type: input.audienceType,
    p_request_id: requestId,
    p_cohort_id: input.cohortId || null,
    p_track_id: input.trackId || null,
    p_pod_id: input.podId || null,
    p_deep_link: deepLink,
  });

  if (rpcError) {
    return {
      success: false,
      error: rpcError.message || "Failed to dispatch notification.",
    };
  }

  const resultObj = data as { recipient_count?: number } | null;

  revalidatePath("/admin/notifications");
  revalidatePath("/notifications");

  return {
    success: true,
    recipientCount: resultObj?.recipient_count ?? 0,
  };
}
