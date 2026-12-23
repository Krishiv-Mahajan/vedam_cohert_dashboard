import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import {
  VERIFICATION_QUEUE_STATUSES,
  evidenceCheckStanding,
  queueBucket,
  type EvidenceCheckRecord,
  type QueueBucket,
} from "../types/verification";

type ClaimStatus = Database["public"]["Enums"]["contribution_claim_status"];

export interface VerificationQueueItem {
  claimId: string;
  status: ClaimStatus;
  bucket: QueueBucket;
  submittedAt: string | null;
  safeExplanation: string | null;
  claimantName: string;
  cohortCode: string;
  repositoryFullName: string;
  pullRequestNumber: number;
  pullRequestTitle: string;
  pullRequestUrl: string;
  authorCount: number;
  missingChecks: number;
  failedChecks: number;
}

export interface VerificationQueueResult {
  items: VerificationQueueItem[];
  error: string | null;
}

/**
 * The claimant's name comes from the claim's authors, not from the membership
 * row: a verification lead may read profiles but not another member's
 * membership, so joining the membership would blank the name.
 */
function claimantName(authors: QueueRow["contribution_claim_authors"]): string {
  const list = authors ?? [];
  const primary = list.find((author) => author.role === "author") ?? list[0];

  return primary?.profiles?.full_name ?? "Member without a name";
}

interface QueueRow {
  id: string;
  status: ClaimStatus;
  submitted_at: string | null;
  safe_explanation: string | null;
  cohort_id: string;
  pull_request_id: string;
  claimant_membership_id: string;
  pull_requests: {
    number: number;
    title: string;
    html_url: string;
    repositories: { full_name: string } | null;
  } | null;
  cohorts: { code: string } | null;
  contribution_claim_authors: Array<{
    user_id: string;
    role: string;
    profiles: { full_name: string | null } | null;
  }> | null;
  claim_evidence_checks: Array<{
    check_type: EvidenceCheckRecord["checkType"];
    result: EvidenceCheckRecord["result"];
  }> | null;
}

/**
 * Claims waiting on contribution staff (F13 / W05), newest submission first.
 *
 * Row level security limits this to the cohorts the caller holds a
 * verification_lead or governance grant for, so the query does not filter by
 * cohort itself; it only narrows to the statuses the queue is about.
 */
export async function getVerificationQueue(): Promise<VerificationQueueResult> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("contribution_claims")
    .select(
      `
      id,
      status,
      submitted_at,
      safe_explanation,
      cohort_id,
      pull_request_id,
      claimant_membership_id,
      pull_requests ( number, title, html_url, repositories ( full_name ) ),
      cohorts ( code ),
      contribution_claim_authors ( user_id, role, profiles!contribution_claim_authors_user_id_fkey ( full_name ) ),
      claim_evidence_checks ( check_type, result, created_at )
    `,
    )
    .in("status", VERIFICATION_QUEUE_STATUSES)
    .order("submitted_at", { ascending: true, nullsFirst: false });

  if (error) {
    return {
      items: [],
      error: "Could not load the verification queue just now.",
    };
  }

  const rows = (data ?? []) as unknown as QueueRow[];
  const items: VerificationQueueItem[] = [];

  for (const row of rows) {
    const bucket = queueBucket(row.status);

    if (!bucket) {
      continue;
    }

    const authorCount = row.contribution_claim_authors?.length ?? 1;
    const standing = evidenceCheckStanding(
      (row.claim_evidence_checks ?? []).map((check) => ({
        checkType: check.check_type,
        result: check.result,
      })),
      authorCount,
    );

    items.push({
      claimId: row.id,
      status: row.status,
      bucket,
      submittedAt: row.submitted_at,
      safeExplanation: row.safe_explanation,
      claimantName: claimantName(row.contribution_claim_authors),
      cohortCode: row.cohorts?.code ?? "—",
      repositoryFullName: row.pull_requests?.repositories?.full_name ?? "—",
      pullRequestNumber: row.pull_requests?.number ?? 0,
      pullRequestTitle: row.pull_requests?.title ?? "Pull request",
      pullRequestUrl: row.pull_requests?.html_url ?? "",
      authorCount,
      missingChecks: standing.missing.length,
      failedChecks: standing.failed.length,
    });
  }

  return { items, error: null };
}
