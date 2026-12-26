import { ZodError } from "zod";
import {
  buildBudgetSourceKey,
  budgetImportRowSchema,
} from "@/features/rewards/procurement/budget-import-contract";
import {
  cohortDaysRowSchema,
  rosterRowSchema,
  phasesRowSchema,
  sessionsRowSchema,
  missionsRowSchema,
  speakersRowSchema,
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
 * Converts a ZodError into a plain-language message for non-technical staff.
 */
function formatZodImportError(rowNumber: number, error: ZodError): string {
  const parts: string[] = [];
  const unknownKeys: string[] = [];

  for (const issue of error.issues) {
    if (issue.code === "unrecognized_keys") {
      unknownKeys.push(...issue.keys);
      continue;
    }

    const field = issue.path.length > 0 ? issue.path.join(".") : "row";

    if (issue.code === "invalid_type") {
      const expected =
        "expected" in issue && typeof issue.expected === "string"
          ? issue.expected
          : "value";
      const received =
        "received" in issue && typeof issue.received === "string"
          ? issue.received
          : "";
      if (received === "undefined" || received === "NaN") {
        parts.push(`\`${field}\` is missing or invalid (needs a ${expected})`);
      } else {
        parts.push(`\`${field}\` must be a ${expected}`);
      }
      continue;
    }

    if (issue.code === "invalid_value" && "values" in issue) {
      const allowed = Array.isArray(issue.values)
        ? issue.values.join(", ")
        : "";
      parts.push(
        allowed
          ? `\`${field}\` must be one of: ${allowed}`
          : `\`${field}\` has an unsupported value`,
      );
      continue;
    }

    parts.push(`\`${field}\`: ${issue.message}`);
  }

  if (unknownKeys.length > 0) {
    parts.push(
      `These columns are not recognised: ${unknownKeys.map((k) => `\`${k}\``).join(", ")}`,
    );
  }

  return `Row ${rowNumber}: ${parts.join(". ")}.`;
}

/**
 * Standard CSV line parser supporting quoted fields with commas and escaped quotes.
 */
export function parseCSV(rawText: string): Array<Record<string, string>> {
  const records: string[][] = [];
  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let closedQuote = false;
  const finishField = () => {
    fields.push(field.trim());
    field = "";
    closedQuote = false;
  };
  const finishRecord = () => {
    finishField();
    if (fields.some((value) => value.length > 0)) records.push(fields);
    fields = [];
  };
  for (let i = 0; i < rawText.length; i++) {
    const char = rawText[i];
    if (inQuotes) {
      if (char === '"' && rawText[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
        closedQuote = true;
      } else field += char;
    } else if (char === ",") finishField();
    else if (char === "\n" || char === "\r") {
      finishRecord();
      if (char === "\r" && rawText[i + 1] === "\n") i++;
    } else if (char === '"') {
      if (field.trim() || closedQuote)
        throw new Error("Unexpected quote in CSV field");
      field = "";
      inQuotes = true;
    } else {
      if (closedQuote && char.trim())
        throw new Error("Unexpected text after quoted CSV field");
      field += char;
    }
  }
  if (inQuotes) throw new Error("Unclosed quoted CSV field");
  if (field.length || fields.length || closedQuote) finishRecord();
  if (records.length === 0) return [];
  const headers = records[0].map((h) =>
    h
      .toLowerCase()
      .replace(/[\s-]+/g, "_")
      .replace(/[^a-z0-9_]/g, ""),
  );
  if (headers.some((h) => !h) || new Set(headers).size !== headers.length) {
    throw new Error(
      "CSV headers must be non-empty and unique after normalization",
    );
  }
  return records.slice(1).map((values, index) => {
    if (values.length !== headers.length)
      throw new Error(`CSV row ${index + 2} has the wrong number of fields`);
    const row: Record<string, string> = Object.create(null);
    headers.forEach((header, index) => {
      row[header] = values[index];
    });
    return row;
  });
}

/**
 * Parses JSON content safely, expecting an array of objects.
 */
export function parseJSON(rawText: string): Array<Record<string, unknown>> {
  const parsed = JSON.parse(rawText);
  if (
    !Array.isArray(parsed) ||
    parsed.some((row) => !row || typeof row !== "object" || Array.isArray(row))
  ) {
    throw new Error("JSON import must be an array of objects");
  }
  return parsed as Array<Record<string, unknown>>;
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
  cohortCode?: string;
}): ParseImportResult {
  const { importType, rawRows, existingKeys, contentChecksum, cohortCode } =
    params;

  if (rawRows.length > 1000) {
    return {
      success: false,
      rows: [],
      preview: {
        totalRows: rawRows.length,
        additions: 0,
        updates: 0,
        skips: 0,
        conflicts: rawRows.length,
      },
      checksum: contentChecksum,
      errors: ["Import exceeds the 1000-row limit"],
    };
  }
  const rows: ParsedImportRow[] = [];
  const seenKeysInBatch = new Set<string>();
  const errors: string[] = [];

  let additions = 0;
  let updates = 0;
  const skips = 0;
  let conflicts = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const original = rawRows[i];
    const raw = Object.fromEntries(
      Object.entries(original).map(([key, value]) => [
        key,
        value === "" ? undefined : value,
      ]),
    );
    const rowNumber = i + 1;
    let sourceKey = `row_${rowNumber}`;
    let validatedPayload: Record<string, unknown> = {};
    let rowError: string | undefined;

    try {
      if (importType === "admissions_roster") {
        const parsed = rosterRowSchema.parse(raw);
        sourceKey = parsed.email;
        validatedPayload = parsed;
      } else if (importType === "cohort_days") {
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
      } else if (importType === "missions") {
        const parsed = missionsRowSchema.parse(raw);
        sourceKey = parsed.code;
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else if (importType === "speakers") {
        const parsed = speakersRowSchema.parse(raw);
        sourceKey = `${parsed.session_code}:${parsed.display_name.toLowerCase()}`;
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else if (importType === "inventory_plan") {
        const parsed = inventoryPlanRowSchema.parse(raw);
        sourceKey =
          parsed.sku ||
          (parsed.variant_id ? String(parsed.variant_id) : `row_${rowNumber}`);
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else if (importType === "budget") {
        const parsed = budgetImportRowSchema.parse(raw);
        sourceKey = cohortCode
          ? buildBudgetSourceKey(cohortCode, parsed.line_key)
          : parsed.line_key;
        validatedPayload = parsed as unknown as Record<string, unknown>;
      } else {
        throw new Error(
          "This import type is not available until its planning contract is approved",
        );
      }
    } catch (err: unknown) {
      if (err instanceof ZodError) {
        rowError = formatZodImportError(rowNumber, err);
      } else if (err instanceof Error) {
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
