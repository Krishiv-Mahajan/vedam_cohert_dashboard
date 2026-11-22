"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessSystemAdmin } from "../utils/admin-authorization";
import type { SystemSettingRevisionItem } from "../types/system";

/**
 * Server action to retrieve full audit revision history for a given system setting key.
 *
 * Enforces RLS & RBAC:
 * - Requires authenticated platform_admin or governance role.
 * - "system setting revisions: platform admins read"
 * - "system setting revisions: governance reads"
 */
export async function getSystemSettingRevisions(
  settingKey: string,
): Promise<SystemSettingRevisionItem[]> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return [];
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessSystemAdmin(authResult)) {
      return [];
    }

    const { data, error } = await supabase
      .from("system_setting_revisions")
      .select(
        `
        id,
        setting_key,
        previous_value,
        new_value,
        changed_by,
        created_at,
        profiles:changed_by (
          full_name,
          display_name
        )
      `,
      )
      .eq("setting_key", settingKey)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[GET_SETTING_REVISIONS_ERROR]", error.message);
      return [];
    }

    return (data || []).map((row) => {
      const profile = row.profiles as unknown as {
        full_name: string;
        display_name: string | null;
      } | null;

      return {
        id: row.id,
        settingKey: row.setting_key,
        previousValue: row.previous_value,
        newValue: row.new_value,
        changedBy: row.changed_by,
        changedByName:
          profile?.display_name || profile?.full_name || "Platform Admin",
        createdAt: row.created_at,
      };
    });
  } catch (err) {
    console.error("[GET_SETTING_REVISIONS_UNEXPECTED]", err);
    return [];
  }
}
