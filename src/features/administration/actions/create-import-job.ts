"use server";

import { computeChecksum } from "../utils/import-checksum";

import { loadInventoryImportKeys } from "../queries/load-inventory-import-keys";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessImportsAdmin } from "../utils/admin-authorization";
import type { Json } from "@/types/database";
import {
  createImportJobSchema,
  type CreateImportJobInput,
  type ImportActionResult,
} from "../types/imports";
import {
  parseCSV,
  parseJSON,
  validateAndPreviewImport,
} from "../utils/import-parser";

export async function createImportJob(
  input: CreateImportJobInput,
): Promise<ImportActionResult> {
  try {
    const parseRes = createImportJobSchema.safeParse(input);
    if (!parseRes.success) {
      return {
        success: false,
        error: parseRes.error.issues[0]?.message ?? "Invalid import parameters",
      };
    }

    const { cohortId, importType, sourceReference, rawContent, format } =
      parseRes.data;

    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required" };
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessImportsAdmin(authResult, cohortId)) {
      return {
        success: false,
        error:
          "Permission denied: Only authorized administrators or curriculum leads can create import jobs.",
      };
    }

    // 1. Parse raw content
    let rawRows: Array<Record<string, unknown>> = [];
    try {
      if (format === "json") {
        rawRows = parseJSON(rawContent);
      } else {
        rawRows = parseCSV(rawContent) as Array<Record<string, unknown>>;
      }
    } catch (parseErr: unknown) {
      return {
        success: false,
        error:
          parseErr instanceof Error
            ? parseErr.message
            : "Failed to parse file content",
      };
    }

    if (rawRows.length === 0) {
      return {
        success: false,
        error: "Import file contains no data rows",
      };
    }

    // 2. Fetch existing keys from target tables for duplicate/update determination
    const existingKeys = new Set<string>();

    if (importType === "cohort_days") {
      const { data: daysData, error: lookupError } = await supabase
        .from("cohort_days")
        .select("day_number")
        .eq("cohort_id", cohortId);
      if (lookupError)
        return {
          success: false,
          error: "Import preview could not be verified. Try again.",
        };
      if (daysData) {
        for (const d of daysData) {
          existingKeys.add(String(d.day_number));
        }
      }
    } else if (importType === "phases") {
      const { data: phasesData, error: lookupError } = await supabase
        .from("cohort_phases")
        .select("sequence")
        .eq("cohort_id", cohortId);
      if (lookupError)
        return {
          success: false,
          error: "Import preview could not be verified. Try again.",
        };
      if (phasesData) {
        for (const p of phasesData) {
          existingKeys.add(String(p.sequence));
        }
      }
    } else if (importType === "sessions") {
      const { data: sessionsData, error: lookupError } = await supabase
        .from("sessions")
        .select("code")
        .eq("cohort_id", cohortId);
      if (lookupError)
        return {
          success: false,
          error: "Import preview could not be verified. Try again.",
        };
      if (sessionsData) {
        for (const s of sessionsData) {
          existingKeys.add(s.code);
        }
      }
    } else if (importType === "inventory_plan") {
      const keys = await loadInventoryImportKeys(supabase, cohortId, rawRows);
      if (!keys) {
        return {
          success: false,
          error:
            "Inventory import preview could not be verified. Please try again.",
        };
      }
      for (const key of keys) existingKeys.add(key);
    }

    // 3. Compute checksum & validate preview
    const checksum = computeChecksum(rawContent);
    const previewResult = validateAndPreviewImport({
      importType,
      rawRows,
      existingKeys,
      contentChecksum: checksum,
    });

    if (!previewResult.success) {
      return {
        success: false,
        error: `Import rejected due to ${previewResult.preview.conflicts} validation conflict(s): ${previewResult.errors[0]}`,
      };
    }

    // Stage the job and every validated row in one audited transaction.
    const { data: jobId, error: stagingError } = await supabase.rpc(
      "stage_programme_import",
      {
        p_cohort_id: cohortId,
        p_import_type: importType,
        p_source_reference: sourceReference,
        p_source_checksum: checksum,
        p_rows: previewResult.rows.map((row) => ({
          source_key: row.sourceKey,
          action: row.action,
          payload: row.payload,
        })) as Json,
        p_preview: previewResult.preview as unknown as Json,
      },
    );
    if (stagingError || !jobId) {
      console.error("[STAGE_IMPORT_ERROR]", stagingError?.code);
      return {
        success: false,
        error: "The import could not be staged. No partial job was saved.",
      };
    }

    revalidatePath("/settings/imports");
    return {
      success: true,
      jobId,
    };
  } catch {
    console.error("[CREATE_IMPORT_JOB_UNEXPECTED]");
    return {
      success: false,
      error: "The import could not be prepared. Try again.",
    };
  }
}
