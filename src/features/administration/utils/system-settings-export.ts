import type { SystemSettingItem } from "../types/system";
import { sanitizeCSVValue } from "./reporting-export";

/** Format authorized settings as data cells, including untrusted descriptions/names. */
export function formatSystemSettingsAsCSV(
  settings: SystemSettingItem[],
): string {
  const headers = [
    "Key",
    "Description",
    "Value (JSON)",
    "Last Updated",
    "Updated By",
    "Revisions",
  ];
  const rows = settings.map((setting) => [
    setting.key,
    setting.description,
    JSON.stringify(setting.value),
    setting.updatedAt,
    setting.updatedByName,
    setting.revisionCount ?? 0,
  ]);
  return [headers, ...rows]
    .map((row) => row.map(sanitizeCSVValue).join(","))
    .join("\n");
}
