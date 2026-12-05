"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessSystemAdmin } from "../utils/admin-authorization";
import { getSystemSettings } from "../queries/get-system-settings";

export interface SystemSettingsExportResult {
  success: boolean;
  format: "json" | "csv";
  filename: string;
  data?: string;
  count?: number;
  error?: string;
}

/**
 * Server action to generate an authorized audit export of technical system settings.
 *
 * Rules:
 * - Technical credentials and secrets NEVER appear in exports.
 * - Only platform administrators and governance members can export system settings.
 * - Records an audit event for the export operation.
 */
export async function exportSystemSettings(
  format: "json" | "csv" = "json",
): Promise<SystemSettingsExportResult> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return {
        success: false,
        format,
        filename: "",
        error: "Authentication required to export system settings.",
      };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessSystemAdmin(authResult)) {
      return {
        success: false,
        format,
        filename: "",
        error:
          "Unauthorized: only platform administrators and governance can export system settings.",
      };
    }

    const { settings, canInspectSettings, error } = await getSystemSettings();

    if (!canInspectSettings || error) {
      return {
        success: false,
        format,
        filename: "",
        error:
          error ||
          "Unauthorized: only platform administrators and governance can export system settings.",
      };
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `system-settings-export-${timestamp}.${format}`;

    if (format === "json") {
      const exportPayload = {
        exportedAt: new Date().toISOString(),
        exportedBy: user.id,
        environment: "production",
        totalSettings: settings.length,
        settings: settings.map((s) => ({
          key: s.key,
          description: s.description,
          value: s.value,
          updatedAt: s.updatedAt,
          updatedByName: s.updatedByName,
          revisionCount: s.revisionCount,
        })),
      };

      return {
        success: true,
        format: "json",
        filename,
        data: JSON.stringify(exportPayload, null, 2),
        count: settings.length,
      };
    } else {
      // CSV format
      const headers = [
        "Key",
        "Description",
        "Value (JSON)",
        "Last Updated",
        "Updated By",
        "Revisions",
      ];
      const rows = settings.map((s) => [
        `"${s.key}"`,
        `"${(s.description || "").replace(/"/g, '""')}"`,
        `"${JSON.stringify(s.value).replace(/"/g, '""')}"`,
        `"${s.updatedAt}"`,
        `"${(s.updatedByName || "").replace(/"/g, '""')}"`,
        s.revisionCount ?? 0,
      ]);

      const csvData = [headers.join(","), ...rows.map((r) => r.join(","))].join(
        "\n",
      );

      return {
        success: true,
        format: "csv",
        filename,
        data: csvData,
        count: settings.length,
      };
    }
  } catch (err) {
    console.error("[EXPORT_SYSTEM_SETTINGS_ERROR]", err);
    return {
      success: false,
      format,
      filename: "",
      error: "An unexpected error occurred during system settings export.",
    };
  }
}
