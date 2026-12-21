"use server";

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
  computeChecksum,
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
      const { data: daysData } = await supabase
        .from("cohort_days")
        .select("day_number")
        .eq("cohort_id", cohortId);
      if (daysData) {
        for (const d of daysData) {
          existingKeys.add(String(d.day_number));
        }
      }
    } else if (importType === "phases") {
      const { data: phasesData } = await supabase
        .from("cohort_phases")
        .select("sequence")
        .eq("cohort_id", cohortId);
      if (phasesData) {
        for (const p of phasesData) {
          existingKeys.add(String(p.sequence));
        }
      }
    } else if (importType === "sessions") {
      const { data: sessionsData } = await supabase
        .from("sessions")
        .select("code")
        .eq("cohort_id", cohortId);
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

    if (!previewResult.success && previewResult.preview.conflicts > 0) {
      return {
        success: false,
        error: `Import rejected due to ${previewResult.preview.conflicts} validation conflict(s): ${previewResult.errors[0]}`,
      };
    }

    // 4. Create import_jobs record in draft status
    const { data: jobData, error: jobError } = await supabase
      .from("import_jobs")
      .insert({
        cohort_id: cohortId,
        import_type: importType,
        source_reference: sourceReference,
        source_checksum: checksum,
        requested_by: user.id,
        status: "draft",
        preview: previewResult.preview as unknown as NonNullable<Json>,
      })
      .select("id")
      .single();

    if (jobError || !jobData) {
      console.error("[CREATE_IMPORT_JOB_ERROR]", jobError);
      return {
        success: false,
        error: jobError?.message || "Failed to create import job",
      };
    }

    const jobId = jobData.id;

    // 5. Stage rows into import_job_rows
    const rowsToInsert = previewResult.rows.map((r) => ({
      job_id: jobId,
      row_number: r.rowNumber,
      source_key: r.sourceKey,
      action: r.action,
      payload: r.payload as unknown as NonNullable<Json>,
      error: r.error ?? null,
    }));

    // Insert in batches of 100
    const chunkSize = 100;
    for (let i = 0; i < rowsToInsert.length; i += chunkSize) {
      const chunk = rowsToInsert.slice(i, i + chunkSize);
      const { error: rowsError } = await supabase
        .from("import_job_rows")
        .insert(chunk);

      if (rowsError) {
        console.error("[STAGE_IMPORT_ROWS_ERROR]", rowsError);
        // Clean up or mark job failed
        await supabase
          .from("import_jobs")
          .update({
            status: "failed",
            error_summary: `Failed to stage rows: ${rowsError.message}`,
          })
          .eq("id", jobId);
        return {
          success: false,
          error: `Failed to stage row batch: ${rowsError.message}`,
        };
      }
    }

    // 6. Transition to validated status
    const { error: updateError } = await supabase
      .from("import_jobs")
      .update({
        status: "validated",
      })
      .eq("id", jobId);

    if (updateError) {
      console.error("[VALIDATE_IMPORT_JOB_ERROR]", updateError);
    }

    revalidatePath("/settings/imports");
    return {
      success: true,
      jobId,
    };
  } catch (err: unknown) {
    console.error("[CREATE_IMPORT_JOB_UNEXPECTED]", err);
    return {
      success: false,
      error:
        err instanceof Error ? err.message : "An unexpected error occurred",
    };
  }
}
