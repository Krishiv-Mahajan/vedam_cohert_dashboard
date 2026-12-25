"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canDispatchNotifications } from "@/features/administration/utils/admin-authorization";
import { getNotificationsInbox } from "../queries/get-notifications-inbox";
import { normalizeSafeInternalPath } from "../utils/safe-path";
import { sendOptionalEmailUpdatesForNotification } from "./send-optional-email-updates";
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

  const normalizedDeepLink = deepLink
    ? normalizeSafeInternalPath(deepLink)
    : null;
  if (deepLink !== null && !normalizedDeepLink) {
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
  const { data, error: rpcError } = await supabase.rpc(
    "dispatch_notification",
    {
      p_title: title,
      p_body: body,
      p_category: input.category,
      p_audience_type: input.audienceType,
      p_request_id: requestId,
      p_cohort_id: input.cohortId || undefined,
      p_track_id: input.trackId || undefined,
      p_pod_id: input.podId || undefined,
      p_deep_link: normalizedDeepLink ?? undefined,
    },
  );

  if (rpcError) {
    return {
      success: false,
      error: rpcError.message || "Failed to dispatch notification.",
    };
  }

  const recipientCount =
    typeof data === "object" &&
    data !== null &&
    !Array.isArray(data) &&
    "recipient_count" in data &&
    typeof data.recipient_count === "number"
      ? data.recipient_count
      : 0;

  const notificationId =
    typeof data === "object" &&
    data !== null &&
    !Array.isArray(data) &&
    "notification_id" in data &&
    typeof data.notification_id === "string"
      ? data.notification_id
      : null;

  if (notificationId) {
    // Non-blocking optional email delivery (respects D09 policy gate & user opt-in)
    await sendOptionalEmailUpdatesForNotification({
      notificationId,
      category: input.category,
      title,
      body,
      deepLink: normalizedDeepLink,
    }).catch((err) => {
      console.error("[OPTIONAL_EMAIL_DISPATCH_ERROR]", err);
    });
  }

  revalidatePath("/admin/notifications");
  revalidatePath("/notifications");

  return {
    success: true,
    recipientCount,
  };
}
