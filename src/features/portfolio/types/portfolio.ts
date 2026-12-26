import { z } from "zod";
import type { Database } from "@/types/database";

/**
 * Types and pure helpers for the member's portfolio (F25 / S16).
 *
 * Covers the private editor, allow-listed public field preview, item-level
 * consent submission (pending independent publisher review), and consent
 * withdrawal. Independent publisher approval is handled separately by a
 * community_publisher who does not own the item.
 */

export type PortfolioSourceType =
  Database["public"]["Enums"]["portfolio_source_type"];

export type PublicationStatus =
  Database["public"]["Enums"]["publication_status"];

export const PORTFOLIO_SOURCE_LABELS: Record<PortfolioSourceType, string> = {
  learning_submission: "Learning evidence",
  contribution_award: "Contribution",
  project: "Project",
  assessment: "Assessment",
};

export const PUBLICATION_STATUS_LABELS: Record<
  PublicationStatus | "private",
  string
> = {
  private: "Private",
  pending_approval: "Pending publisher review",
  published: "Published",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  removed: "Removed",
};

export const PORTFOLIO_TITLE_MAX = 200;
export const PORTFOLIO_SUMMARY_MAX = 5000;
export const PORTFOLIO_HEADLINE_MAX = 200;
export const PORTFOLIO_DISPLAY_NAME_MAX = 100;
export const PORTFOLIO_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{2,62}$/;
export const PORTFOLIO_END_REASON_MAX = 500;

export interface PortfolioSummary {
  id: string;
  publicDisplayName: string | null;
  publicSlug: string | null;
  headline: string | null;
  summary: string | null;
  updatedAt: string;
}

export interface PortfolioPublicationView {
  id: string;
  status: PublicationStatus;
  consentedAt: string;
  publishedAt: string | null;
  endedAt: string | null;
  endReason: string | null;
}

export interface ConsentPolicyState {
  available: boolean;
  policyVersionId: string | null;
  reason: string | null;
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
  publication: PortfolioPublicationView | null;
}

export interface PublicPortfolioFieldPreview {
  displayName: string;
  slug: string | null;
  headline: string | null;
  summary: string | null;
  sourceLabel: string;
  publicTitle: string;
  publicSummary: string | null;
}

export interface PortfolioCandidate {
  sourceType: PortfolioSourceType;
  sourceId: string;
  title: string;
  detail: string | null;
  added: boolean;
}

export const portfolioProfileSchema = z.object({
  publicDisplayName: z
    .string()
    .trim()
    .max(
      PORTFOLIO_DISPLAY_NAME_MAX,
      "Keep the public display name under 100 characters.",
    )
    .optional(),
  publicSlug: z
    .string()
    .trim()
    .refine(
      (value) => value.length === 0 || PORTFOLIO_SLUG_PATTERN.test(value),
      "Use 3 to 63 lowercase letters, numbers, or hyphens, starting with a letter or number.",
    )
    .optional(),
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

export const portfolioConsentSchema = z.object({
  itemId: z.string().uuid("Choose a portfolio item."),
  consentConfirmed: z.literal("on", {
    error: "Confirm that you want to submit this item for public review.",
  }),
});

export const withdrawPortfolioConsentSchema = z.object({
  publicationId: z.string().uuid("Publication record not found."),
  reason: z
    .string()
    .trim()
    .max(PORTFOLIO_END_REASON_MAX, "Keep the reason under 500 characters.")
    .optional(),
});

export type PortfolioItemInput = z.input<typeof portfolioItemSchema>;

export function describeSourceType(sourceType: PortfolioSourceType): string {
  return PORTFOLIO_SOURCE_LABELS[sourceType] ?? "Evidence";
}

export function isPublicationActive(
  publication: Pick<PortfolioPublicationView, "status"> | null | undefined,
): boolean {
  return (
    publication?.status === "pending_approval" ||
    publication?.status === "published"
  );
}

/**
 * Strict allow-list projection of the only fields exposed on public portfolio
 * surfaces. Private evidence links, reviewer notes, contact details, wallet
 * balances, support records, and rubric internals are excluded by construction.
 */
export function buildPublicPortfolioPreview(
  portfolio: Pick<
    PortfolioSummary,
    "publicDisplayName" | "publicSlug" | "headline" | "summary"
  > | null,
  item: Pick<
    PortfolioItemView,
    "sourceLabel" | "publicTitle" | "publicSummary"
  >,
): PublicPortfolioFieldPreview {
  return {
    displayName: portfolio?.publicDisplayName?.trim() || "Anonymous Builder",
    slug: portfolio?.publicSlug?.trim() || null,
    headline: portfolio?.headline?.trim() || null,
    summary: portfolio?.summary?.trim() || null,
    sourceLabel: item.sourceLabel,
    publicTitle: item.publicTitle,
    publicSummary: item.publicSummary?.trim() || null,
  };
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

  const publishedCount = items.filter(
    (item) => item.publication?.status === "published",
  ).length;
  const pendingCount = items.filter(
    (item) => item.publication?.status === "pending_approval",
  ).length;
  const privateCount = items.length - publishedCount - pendingCount;
  const itemLabel = items.length === 1 ? "1 item" : `${items.length} items`;

  if (publishedCount === 0 && pendingCount === 0) {
    return `${itemLabel}, private. Nothing here is public yet.`;
  }

  const parts: string[] = [];
  if (publishedCount > 0) parts.push(`${publishedCount} published`);
  if (pendingCount > 0) parts.push(`${pendingCount} pending review`);
  if (privateCount > 0) parts.push(`${privateCount} private`);

  return `${itemLabel}: ${parts.join(", ")}.`;
}
