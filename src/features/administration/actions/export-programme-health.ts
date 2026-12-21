"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import { canAccessProgrammeHealth } from "../utils/admin-authorization";
import { getProgrammeHealth } from "../queries/get-programme-health";
import {
  formatProgrammeHealthAsCSV,
  formatProgrammeHealthAsJSON,
} from "../utils/reporting-export";
import type { ProgrammeHealthFilter } from "../types/reporting";

export interface ProgrammeHealthExportInput extends ProgrammeHealthFilter {
  format?: "csv" | "json";
}

export interface ProgrammeHealthExportResult {
  success: boolean;
  format: "csv" | "json";
  fileName: string;
  data?: string;
  error?: string;
  rowCount?: number;
}

/**
 * Server action to export role-scoped Programme Health Report as CSV or JSON.
 * Re-validates authentication, authorization, and cohort/track scope server-side.
 */
export async function exportProgrammeHealth(
  input: ProgrammeHealthExportInput,
): Promise<ProgrammeHealthExportResult> {
  const format: "csv" | "json" = input.format === "json" ? "json" : "csv";

  try {
    if (!input.cohortId || typeof input.cohortId !== "string") {
      return {
        success: false,
        format,
        fileName: "",
        error: "Cohort ID is required to export programme health.",
      };
    }

    const supabase = await createClient();

    // 1. Authenticate caller (fail closed)
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        success: false,
        format,
        fileName: "",
        error: "Authentication required to export programme health.",
      };
    }

    // 2. Authorize caller against F29 capability and scope
    const authResult = await getUserAuthorization(supabase, user.id);
    if (!canAccessProgrammeHealth(authResult, input.cohortId, input.trackId)) {
      return {
        success: false,
        format,
        fileName: "",
        error:
          "Unauthorized: You do not possess required staff permissions to export programme health for this scope.",
      };
    }

    // 3. Fetch canonical reporting data using existing query engine
    const healthResult = await getProgrammeHealth({
      cohortId: input.cohortId,
      trackId: input.trackId,
      windowDays: input.windowDays,
    });

    if (!healthResult.success || !healthResult.report) {
      return {
        success: false,
        format,
        fileName: "",
        error:
          healthResult.error || "Failed to compile programme health report.",
      };
    }

    const report = healthResult.report;

    // 4. Generate Export Content
    let exportData = "";
    let rowCount = 0;

    if (format === "json") {
      exportData = formatProgrammeHealthAsJSON(report);
      rowCount = report.milestones.milestones.length;
    } else {
      exportData = formatProgrammeHealthAsCSV(report);
      rowCount = exportData.split("\n").length;
    }

    // 5. Construct Deterministic, Safe Filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const safeCohortCode = (report.overview.cohortCode || input.cohortId)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_");
    const safeTrackScope = input.trackId
      ? `track-${input.trackId.slice(0, 8)}`
      : "cohort-wide";

    const fileName = `programme-health-${safeCohortCode}-${safeTrackScope}-${timestamp}.${format}`;

    return {
      success: true,
      format,
      fileName,
      data: exportData,
      rowCount,
    };
  } catch (err) {
    console.error("[EXPORT_PROGRAMME_HEALTH_ERROR]", err);
    return {
      success: false,
      format,
      fileName: "",
      error:
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during report export.",
    };
  }
}
