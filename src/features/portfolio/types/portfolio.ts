import { z } from "zod";
import type { Database } from "@/types/database";

/**
 * Types and pure helpers for the member's portfolio (F25 / S16).
 *
 * This is the private editor only. Nothing here publishes anything: consent and
 * the publication request are a separate step, and every item starts private.
 */

export type PortfolioSourceType =
  Database["public"]["Enums"]["portfolio_source_type"];

export const PORTFOLIO_SOURCE_LABELS: Record<PortfolioSourceType, string> = {
  learning_submission: "Learning evidence",
  contribution_award: "Contribution",
  project: "Project",
  assessment: "Assessment",
};

export const PORTFOLIO_TITLE_MAX = 200;
export const PORTFOLIO_SUMMARY_MAX = 5000;
export const PORTFOLIO_HEADLINE_MAX = 200;

export interface PortfolioSummary {
  id: string;
  headline: string | null;
  summary: string | null;
  updatedAt: string;
}

export interface PortfolioItemView {
  id: string;
  sourceId: string;
  sourceType: PortfolioSourceType;
  sourceLabel: string;
  sourceTitle: string;
  publicTitle: string;
  publicSummary: string | null;
  sortOrder: number;
}

export interface PortfolioCandidate {
  sourceType: PortfolioSourceType;
  sourceId: string;
  title: string;
  detail: string | null;
  added: boolean;
}

export const portfolioProfileSchema = z.object({
  headline: z
    .string()
    .trim()
    .max(PORTFOLIO_HEADLINE_MAX, "Keep the headline under 200 characters.")
    .optional(),
  summary: z
    .string()
    .trim()
    .max(PORTFOLIO_SUMMARY_MAX, "Keep the summary under 5000 characters.")
    .optional(),
});

export const portfolioItemSchema = z.object({
  sourceType: z.enum([
    "learning_submission",
    "contribution_award",
    "project",
    "assessment",
  ]),
  sourceId: z.string().uuid("Choose an item to add."),
  publicTitle: z
    .string()
    .trim()
    .min(1, "Give the item a public title.")
    .max(PORTFOLIO_TITLE_MAX, "Keep the title under 200 characters."),
  publicSummary: z
    .string()
    .trim()
    .max(PORTFOLIO_SUMMARY_MAX, "Keep the summary under 5000 characters.")
    .optional(),
});

export type PortfolioItemInput = z.input<typeof portfolioItemSchema>;

export function describeSourceType(sourceType: PortfolioSourceType): string {
  return PORTFOLIO_SOURCE_LABELS[sourceType] ?? "Evidence";
}

/**
 * The column a source writes into. The table's own check constraint allows
 * exactly one source id per item, and the guard then proves the work is the
 * member's own, so the editor must never send two.
 */
export function sourceColumnFor(
  sourceType: PortfolioSourceType,
):
  | "learning_submission_id"
  | "contribution_award_id"
  | "project_id"
  | "assessment_submission_id" {
  switch (sourceType) {
    case "learning_submission":
      return "learning_submission_id";
    case "contribution_award":
      return "contribution_award_id";
    case "project":
      return "project_id";
    case "assessment":
      return "assessment_submission_id";
  }
}

/** Next sort order, so a new item lands at the bottom without a gap. */
export function nextSortOrder(items: Array<{ sortOrder: number }>): number {
  return (
    items.reduce((highest, item) => Math.max(highest, item.sortOrder), 0) + 1
  );
}

/**
 * Moves one item up or down and returns the full id order. Keeping this pure
 * means the action only has to write the numbers it is given.
 */
export function moveItemOrder(
  items: Array<{ id: string }>,
  itemId: string,
  direction: "up" | "down",
): string[] {
  const ids = items.map((item) => item.id);
  const index = ids.indexOf(itemId);
  if (index === -1) {
    return ids;
  }
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) {
    return ids;
  }
  [ids[index], ids[target]] = [ids[target], ids[index]];
  return ids;
}

export function isAlreadyAdded(
  candidates: PortfolioCandidate[],
  sourceType: PortfolioSourceType,
  sourceId: string,
): boolean {
  return candidates.some(
    (candidate) =>
      candidate.sourceType === sourceType && candidate.sourceId === sourceId,
  );
}

export function summarisePortfolio(items: PortfolioItemView[]): string {
  if (items.length === 0) {
    return "No items yet. Your portfolio is private.";
  }
  if (items.length === 1) {
    return "1 item, private. Nothing here is public yet.";
  }
  return `${items.length} items, private. Nothing here is public yet.`;
}
