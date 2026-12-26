import type { Database } from "@/types/database";

export type ContentKind = Database["public"]["Enums"]["content_kind"];
export type ContentAudience = Database["public"]["Enums"]["content_audience"];
export type ContentStatus = Database["public"]["Enums"]["content_status"];
export type ContentVersionStatus =
  Database["public"]["Enums"]["content_version_status"];

export interface ContentVersionItem {
  id: string;
  contentItemId: string;
  versionNumber: number;
  status: ContentVersionStatus;
  title: string;
  body: string | null;
  attachmentPaths: string[];
  changeSummary: string | null;
  draftedBy: string;
  draftedByName?: string | null;
  publishedBy: string | null;
  publishedByName?: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContentItemDetails {
  id: string;
  slug: string;
  kind: ContentKind;
  audience: ContentAudience;
  cohortId: string | null;
  cohortName?: string | null;
  ownerId: string;
  ownerName?: string | null;
  status: ContentStatus;
  firstPublishedAt: string | null;
  withdrawnAt: string | null;
  withdrawnReason: string | null;
  createdAt: string;
  updatedAt: string;
  currentVersion: ContentVersionItem | null;
  versions: ContentVersionItem[];
}

export interface ContentPublishingDashboardData {
  totalItems: number;
  publishedCount: number;
  draftCount: number;
  withdrawnCount: number;
  items: ContentItemDetails[];
  cohorts: Array<{
    id: string;
    name: string;
    code: string;
  }>;
}

export interface DraftContentInput {
  itemId?: string; // if drafting new version of existing item
  slug?: string;
  kind: ContentKind;
  audience: ContentAudience;
  cohortId?: string | null;
  title: string;
  body: string;
  changeSummary?: string | null;
}

export interface PublishContentVersionInput {
  versionId: string;
  itemId: string;
}

export interface WithdrawContentInput {
  itemId: string;
  reason: string;
}

export interface PublicPolicyItem {
  id: string;
  key: string;
  title: string;
  description: string | null;
  versionNumber: number;
  publicSummary: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  approvedAt: string | null;
  unresolvedKeys: string[];
}

export interface PublicFaqItem {
  question: string;
  answer: string;
  category:
    "admissions" | "curriculum" | "contributions" | "hardware" | "appeals";
}

export interface PublishedContentView {
  id: string;
  slug: string;
  kind: ContentKind;
  audience: ContentAudience;
  cohortId: string | null;
  cohortName: string | null;
  versionNumber: number;
  title: string;
  body: string | null;
  publishedAt: string | null;
  firstPublishedAt: string | null;
  updatedAt: string;
}
