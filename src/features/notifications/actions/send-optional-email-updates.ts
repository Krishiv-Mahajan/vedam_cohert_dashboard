import "server-only";

import { getOptionalBrevoEnv } from "@/config/env";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildNotificationEmailContent,
  sendBrevoEmail,
} from "../utils/brevo-email";
import type { NotificationCategory } from "../types/notifications";

export interface OptionalEmailDispatchResult {
  attempted: number;
  sent: number;
  failed: number;
  skippedReason?:
    "BREVO_NOT_CONFIGURED" | "D09_UNRESOLVED" | "NO_OPTED_IN_USERS";
}

/**
 * Dispatches optional email updates via Brevo for a notification to recipients
 * who have explicitly enabled `email_enabled` for that category.
 *
 * Respects PRD Decision D09: if D09 is not resolved in `policy_decisions`,
 * external email delivery is skipped without modifying DB state.
 */
export async function sendOptionalEmailUpdatesForNotification(params: {
  notificationId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  deepLink?: string | null;
}): Promise<OptionalEmailDispatchResult> {
  const brevoEnv = getOptionalBrevoEnv();
  if (!brevoEnv) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skippedReason: "BREVO_NOT_CONFIGURED",
    };
  }

  const admin = createAdminClient();

  // 1. Enforce Decision D09 gate before any external channel delivery
  const { data: d09 } = await admin
    .from("policy_decisions")
    .select("status")
    .eq("code", "D09")
    .maybeSingle();

  if (d09?.status !== "resolved") {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skippedReason: "D09_UNRESOLVED",
    };
  }

  // 2. Fetch recipients for this notification
  const { data: recipients, error: recipientsError } = await admin
    .from("notification_recipients")
    .select("id, user_id")
    .eq("notification_id", params.notificationId);

  if (recipientsError || !recipients?.length) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skippedReason: "NO_OPTED_IN_USERS",
    };
  }

  const userIds = recipients.map((r) => r.user_id);

  // 3. Filter to recipients who opted in to email updates for this category
  const { data: prefs, error: prefsError } = await admin
    .from("notification_preferences")
    .select("user_id")
    .eq("category", params.category)
    .eq("email_enabled", true)
    .in("user_id", userIds);

  if (prefsError || !prefs?.length) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skippedReason: "NO_OPTED_IN_USERS",
    };
  }

  const optedInUserIds = new Set(prefs.map((p) => p.user_id));
  const targetRecipients = recipients.filter((r) =>
    optedInUserIds.has(r.user_id),
  );

  if (targetRecipients.length === 0) {
    return {
      attempted: 0,
      sent: 0,
      failed: 0,
      skippedReason: "NO_OPTED_IN_USERS",
    };
  }

  const appOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);

  const emailContent = buildNotificationEmailContent({
    title: params.title,
    body: params.body,
    deepLink: params.deepLink,
    appOrigin,
  });

  let sent = 0;
  let failed = 0;

  for (const recipient of targetRecipients) {
    const { data: userRes, error: userErr } =
      await admin.auth.admin.getUserById(recipient.user_id);

    const toEmail = userRes?.user?.email;
    if (userErr || !toEmail) {
      failed += 1;
      await admin.from("notification_deliveries").insert({
        recipient_id: recipient.id,
        channel: "email",
        status: "failed",
        attempts: 1,
        last_error: userErr?.message || "Recipient email unavailable.",
      });
      continue;
    }

    const toName =
      typeof userRes.user.user_metadata?.full_name === "string"
        ? userRes.user.user_metadata.full_name
        : null;

    const result = await sendBrevoEmail(brevoEnv, {
      toEmail,
      toName,
      subject: emailContent.subject,
      textContent: emailContent.textContent,
      htmlContent: emailContent.htmlContent,
    });

    if (result.ok) {
      sent += 1;
      await admin.from("notification_deliveries").insert({
        recipient_id: recipient.id,
        channel: "email",
        status: "sent",
        attempts: 1,
        sent_at: new Date().toISOString(),
      });
    } else {
      failed += 1;
      await admin.from("notification_deliveries").insert({
        recipient_id: recipient.id,
        channel: "email",
        status: "failed",
        attempts: 1,
        last_error: result.error ?? "Unknown Brevo delivery error",
      });
    }
  }

  return {
    attempted: targetRecipients.length,
    sent,
    failed,
  };
}
