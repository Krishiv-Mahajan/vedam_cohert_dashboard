import { z } from "zod";
import type { Database } from "@/types/database";

export type BudgetCategory = Database["public"]["Enums"]["budget_category"];
export type BudgetStatus = Database["public"]["Enums"]["budget_status"];
export type ImportRowAction = Database["public"]["Enums"]["import_row_action"];

export const BUDGET_CATEGORIES = [
  "speakers",
  "merchandise",
  "events",
  "operations",
  "benefits",
  "other",
] as const satisfies readonly BudgetCategory[];

/**
 * Matches private.procurement_money() in PostgreSQL:
 * non-negative decimal string with up to 10 integer digits and at most 2 decimals.
 */
export const PROCUREMENT_MONEY_REGEX = /^[0-9]{1,10}(?:\.[0-9]{1,2})?$/;

export const BUDGET_LINE_KEY_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,63}$/;

export const budgetImportRowSchema = z.strictObject({
  line_key: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(
      z
        .string()
        .regex(
          BUDGET_LINE_KEY_REGEX,
          "line_key must be 2-64 characters (A-Z, 0-9, _, -)",
        ),
    ),
  category: z.enum(BUDGET_CATEGORIES),
  description: z.string().trim().min(1).max(1000),
  currency: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z]{3}$/, "currency must be a 3-letter code")),
  proposed_amount: z
    .string()
    .trim()
    .regex(
      PROCUREMENT_MONEY_REGEX,
      "proposed_amount must be a non-negative decimal string with up to 2 decimals",
    ),
  budget_id: z.string().trim().uuid().optional().nullable(),
  planned_quantity: z.coerce
    .number()
    .int()
    .min(1)
    .max(999999)
    .optional()
    .nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export type BudgetImportRow = z.infer<typeof budgetImportRowSchema>;

export interface ExistingBudgetSummary {
  id: string;
  sourceKey: string;
  status: BudgetStatus;
  category: BudgetCategory;
  description: string;
  currency: string;
  proposedAmount: string;
  proposalRevision: number;
  sessionId: string | null;
  approvalRequestId: string | null;
  hasQuotes: boolean;
}

export interface BudgetProposalRpcCommand {
  p_kind: "budget";
  p_id: string;
  p_parent: null;
  p_expected: number;
  p_action: "save";
  p_fields: {
    cohortId: string;
    category: BudgetCategory;
    description: string;
    currency: string;
    amount: string;
  };
}

export function buildBudgetSourceKey(
  cohortCode: string,
  lineKey: string,
): string {
  return `${cohortCode.trim().toUpperCase()}:${lineKey.trim().toUpperCase()}`;
}

/**
 * Classifies a validated budget import row against duplicate sheet keys
 * and existing cohort budget lines. Never permits overwriting approved,
 * closed, session-linked, or in-review budgets.
 */
export function classifyBudgetImportRow(params: {
  row: BudgetImportRow;
  sourceKey: string;
  seenSourceKeys: Set<string>;
  existing?: ExistingBudgetSummary;
}): { action: ImportRowAction; error?: string } {
  const { row, sourceKey, seenSourceKeys, existing } = params;

  if (seenSourceKeys.has(sourceKey)) {
    return {
      action: "conflict",
      error: `Duplicate line_key "${row.line_key}" in import sheet.`,
    };
  }
  seenSourceKeys.add(sourceKey);

  if (!existing) {
    return { action: "create" };
  }

  if (existing.status !== "proposed") {
    return {
      action: "conflict",
      error: `Existing budget line is "${existing.status}" and cannot be modified by import.`,
    };
  }

  if (existing.sessionId !== null) {
    return {
      action: "conflict",
      error: "Session-linked legacy budget lines are read-only.",
    };
  }

  if (existing.approvalRequestId !== null) {
    return {
      action: "conflict",
      error: "Budget line is linked to an F38 approval request.",
    };
  }

  if (existing.hasQuotes && existing.currency.trim() !== row.currency) {
    return {
      action: "conflict",
      error: "Currency cannot change once quotes exist.",
    };
  }

  const unchanged =
    existing.category === row.category &&
    existing.description === row.description &&
    existing.currency.trim() === row.currency &&
    existing.proposedAmount === row.proposed_amount;

  return { action: unchanged ? "skip" : "update" };
}

/**
 * Produces the exact save_procurement_proposal RPC payload for draft staging.
 * Strictly draft-only: never sets approved_amount, status, quotes,
 * expenditures, or wallet holds.
 */
export function toBudgetProposalCommand(params: {
  row: BudgetImportRow;
  cohortId: string;
  budgetId: string;
  expectedRevision: number;
}): BudgetProposalRpcCommand {
  const { row, cohortId, budgetId, expectedRevision } = params;
  return {
    p_kind: "budget",
    p_id: budgetId,
    p_parent: null,
    p_expected: expectedRevision,
    p_action: "save",
    p_fields: {
      cohortId,
      category: row.category,
      description: row.description,
      currency: row.currency,
      amount: row.proposed_amount,
    },
  };
}
