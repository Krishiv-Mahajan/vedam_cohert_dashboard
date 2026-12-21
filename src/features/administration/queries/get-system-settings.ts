import { createClient } from "@/lib/supabase/server";
import type { SystemSettingItem } from "../types/system";

export interface SystemSettingsQueryResult {
  settings: SystemSettingItem[];
  canManageSettings: boolean;
  canInspectSettings: boolean;
  error?: string;
}

/**
 * Retrieves all non-secret system settings.
 *
 * Enforces RLS:
 * - "system settings: platform admins manage"
 * - "system settings: governance reads"
 */
export async function getSystemSettings(): Promise<SystemSettingsQueryResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        settings: [],
        canManageSettings: false,
        canInspectSettings: false,
        error: "Unauthenticated",
      };
    }

    // 1. Check user roles (platform_admin or governance)
    const { data: userGrants } = await supabase
      .from("role_grants")
      .select("role")
      .eq("user_id", user.id)
      .eq("status", "active")
      .in("role", ["platform_admin", "governance"]);

    const roles = (userGrants || []).map((g) => g.role);
    const canManageSettings = roles.includes("platform_admin");
    const canInspectSettings =
      canManageSettings || roles.includes("governance");

    if (!canInspectSettings) {
      return {
        settings: [],
        canManageSettings: false,
        canInspectSettings: false,
      };
    }

    // 2. Fetch system settings
    const { data: rawSettings, error } = await supabase
      .from("system_settings")
      .select(
        `
        key,
        value,
        description,
        updated_at,
        updated_by,
        profiles:updated_by (
          full_name,
          display_name
        )
      `,
      )
      .order("key", { ascending: true });

    if (error) {
      console.error("[GET_SYSTEM_SETTINGS_ERROR]", error.message);
      return {
        settings: [],
        canManageSettings,
        canInspectSettings,
        error: error.message,
      };
    }

    // 3. Fetch revision counts per setting
    const { data: rawRevisions } = await supabase
      .from("system_setting_revisions")
      .select("setting_key");

    const countsMap = new Map<string, number>();
    (rawRevisions || []).forEach((r) => {
      countsMap.set(r.setting_key, (countsMap.get(r.setting_key) || 0) + 1);
    });

    const settings: SystemSettingItem[] = (rawSettings || []).map((row) => {
      const profile = row.profiles as unknown as {
        full_name: string;
        display_name: string | null;
      } | null;

      return {
        key: row.key,
        value: row.value,
        description: row.description,
        updatedAt: row.updated_at,
        updatedBy: row.updated_by,
        updatedByName:
          profile?.display_name || profile?.full_name || "System Seed",
        revisionCount: countsMap.get(row.key) || 0,
      };
    });

    return {
      settings,
      canManageSettings,
      canInspectSettings,
    };
  } catch (err) {
    console.error("[GET_SYSTEM_SETTINGS_UNEXPECTED]", err);
    return {
      settings: [],
      canManageSettings: false,
      canInspectSettings: false,
      error: "An unexpected error occurred while loading system settings.",
    };
  }
}
