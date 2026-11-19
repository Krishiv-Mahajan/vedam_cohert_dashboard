import { createHash } from "crypto";
import {
  cohortDaysRowSchema,
  phasesRowSchema,
  sessionsRowSchema,
  inventoryPlanRowSchema,
  type ImportRowAction,
  type ImportType,
  type ImportPreviewStats,
} from "../types/imports";

export interface ParsedImportRow {
  rowNumber: number;
  sourceKey: string;
  action: ImportRowAction;
  payload: Record<string, unknown>;
  error?: string;
}

export interface ParseImportResult {
  success: boolean;
  rows: ParsedImportRow[];
  preview: ImportPreviewStats;
  checksum: string;
  errors: string[];
}

/**
 * Standard CSV line parser supporting quoted fields with commas and escaped quotes.
 */
export function parseCSV(rawText: string): Array<Record<string, string>> {
  const lines = rawText
    .split(/\r\n|\n|\r/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return [];
  }

  const parseLine = (line: string): string[] => {
    const fields: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === "," && !inQuotes) {
        fields.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    fields.push(current.trim());
    return fields;
  };

  const rawHeaders = parseLine(lines[0]);
  const headers = rawHeaders.map((h) =>
    h
      .toLowerCase()
      .replace(/[\s-]+/g, "_")
      .replace(/[^a-z0-9_]/g, ""),
  );

  const results: Array<Record<string, string>> = [];
  for (let idx = 1; idx < lines.length; idx++) {
    const values = parseLine(lines[idx]);
    const rowObj: Record<string, string> = {};
    for (let hIdx = 0; hIdx < headers.length; hIdx++) {
      rowObj[headers[hIdx]] = values[hIdx] ?? "";
    }
    results.push(rowObj);
  }

  return results;
}

/**
 * Parses JSON content safely, expecting an array of objects.
 */
export function parseJSON(rawText: string): Array<Record<string, unknown>> {
  const parsed = JSON.parse(rawText);
  if (!Array.isArray(parsed)) {
    throw new Error("JSON import must be an array of objects");
  }
  return parsed as Array<Record<string, unknown>>;
}

/**
 * Calculates SHA-256 checksum of raw content for audit and verification.
 */
export function computeChecksum(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * Validates raw rows against the corresponding schema and existing database keys
 * to determine actions (create vs update), detect duplicates, and generate preview metrics.
 */
export function validateAndPreviewImport(params: {
  importType: ImportType;
  rawRows: Array<Record<string, unknown>>;
  existingKeys: Set<string>;
  contentChecksum: string;
}): ParseImportResult {
  const { importType, rawRows, existingKeys, contentChecksum } = params;

  const rows: ParsedImportRow[] = [];
  const seenKeysInBatch = new Set<string>();
  const errors: string[] = [];

  let additions = 0;
  let updates = 0;
  const skips = 0;
  let conflicts = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];
    const rowNumber = i + 1;
    let sourceKey = `row_${rowNumber}`;
    let validatedPayload: Record<string, unknown> = {};
    let rowError: string | undefined;

    try {
      if (importType === "cohort_days") {
        const parsed = cohortDaysRowSchema.parse(raw);
        sourceKey = String(parsed.day_number);
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else if (importType === "phases") {
        const parsed = phasesRowSchema.parse(raw);
        sourceKey = String(parsed.sequence);
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else if (importType === "sessions") {
        const parsed = sessionsRowSchema.parse(raw);
        sourceKey = parsed.code;
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else if (importType === "inventory_plan") {
        const parsed = inventoryPlanRowSchema.parse(raw);
        sourceKey =
          parsed.sku ||
          (parsed.variant_id ? String(parsed.variant_id) : `row_${rowNumber}`);
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else {
        // Fallback for generic import types (missions, speakers, etc.)
        sourceKey = String(raw.code || raw.id || raw.key || `row_${rowNumber}`);
        validatedPayload = raw;
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        rowError = `Row ${rowNumber}: ${err.message}`;
      } else {
        rowError = `Row ${rowNumber}: Invalid format`;
      }
    }

    if (rowError) {
      conflicts++;
      errors.push(rowError);
      rows.push({
        rowNumber,
        sourceKey,
        action: "conflict",
        payload: raw,
        error: rowError,
      });
      continue;
    }

    // Check duplicate within the incoming file batch
    if (seenKeysInBatch.has(sourceKey)) {
      const dupError = `Row ${rowNumber}: Duplicate key '${sourceKey}' within imported batch`;
      conflicts++;
      errors.push(dupError);
      rows.push({
        rowNumber,
        sourceKey,
        action: "conflict",
        payload: validatedPayload,
        error: dupError,
      });
      continue;
    }
    seenKeysInBatch.add(sourceKey);

    // Determine create vs update against existing database records
    const isExisting = existingKeys.has(sourceKey);
    const action: ImportRowAction = isExisting ? "update" : "create";

    if (action === "create") {
      additions++;
    } else {
      updates++;
    }

    rows.push({
      rowNumber,
      sourceKey,
      action,
      payload: validatedPayload,
    });
  }

  const success = conflicts === 0 && rows.length > 0;

  return {
    success,
    rows,
    preview: {
      totalRows: rows.length,
      additions,
      updates,
      skips,
      conflicts,
      errors: errors.slice(0, 10), // Limit error preview to top 10
    },
    checksum: contentChecksum,
    errors,
  };
}
