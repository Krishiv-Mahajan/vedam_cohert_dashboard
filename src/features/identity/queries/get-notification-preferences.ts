import { createClient } from "@/lib/supabase/server";
import {
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
  type NotificationPreferenceItem,
  type NotificationPreferencesResponse,
} from "../types/preferences";

/**
 * Retrieves the current user's notification preferences across all 5 standard categories.
 *
 * Enforces RLS:
 * - "notification preferences: users manage own" (user_id = auth.uid())
 * - Also inspects Decision D09 status to know whether external email delivery is approved.
 */
export async function getNotificationPreferences(
  userId?: string,
): Promise<NotificationPreferencesResponse> {
  const supabase = await createClient();

  let targetUserId = userId;
  if (!targetUserId) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        preferences: NOTIFICATION_CATEGORIES.map((cat) => ({
          category: cat,
          inAppEnabled: true,
          emailEnabled: false,
          updatedAt: new Date().toISOString(),
        })),
        isD09Resolved: false,
      };
    }
    targetUserId = user.id;
  }

  // 1. Fetch existing stored preferences for the user
  const { data: storedPrefs, error } = await supabase
    .from("notification_preferences")
    .select("category, in_app_enabled, email_enabled, updated_at")
    .eq("user_id", targetUserId);

  if (error) {
    console.error("[GET_NOTIFICATION_PREFERENCES_ERROR]", error.message);
  }

  const prefsMap = new Map<
    string,
    { inApp: boolean; email: boolean; updatedAt: string }
  >();
  (storedPrefs || []).forEach((row) => {
    prefsMap.set(row.category, {
      inApp: row.in_app_enabled,
      email: row.email_enabled,
      updatedAt: row.updated_at,
    });
  });

  // 2. Check Decision D09 status
  const { data: d09Decision } = await supabase
    .from("policy_decisions")
    .select("status")
    .eq("code", "D09")
    .maybeSingle();

  const isD09Resolved = d09Decision?.status === "resolved";

  // 3. Assemble complete list with safe defaults for missing categories
  const nowStr = new Date().toISOString();
  const preferences: NotificationPreferenceItem[] = NOTIFICATION_CATEGORIES.map(
    (cat: NotificationCategory) => {
      const existing = prefsMap.get(cat);
      return {
        category: cat,
        inAppEnabled: existing ? existing.inApp : true,
        emailEnabled: existing ? existing.email : false,
        updatedAt: existing ? existing.updatedAt : nowStr,
      };
    },
  );

  return {
    preferences,
    isD09Resolved,
  };
}
