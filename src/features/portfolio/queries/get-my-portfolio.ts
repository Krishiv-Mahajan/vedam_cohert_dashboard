import { createClient } from "@/lib/supabase/server";
import {
  describeSourceType,
  isPublicationActive,
  sourceColumnFor,
  type ConsentPolicyState,
  type PortfolioItemView,
  type PortfolioPublicationView,
  type PortfolioSourceType,
  type PortfolioSummary,
  type PublicationStatus,
} from "../types/portfolio";

export interface MyPortfolioResult {
  portfolio: PortfolioSummary | null;
  items: PortfolioItemView[];
  consentPolicy: ConsentPolicyState;
  error: string | null;
}

interface ItemRow {
  id: string;
  source_type: PortfolioSourceType;
  learning_submission_id: string | null;
  contribution_award_id: string | null;
  project_id: string | null;
  assessment_submission_id: string | null;
  public_title: string;
  public_summary: string | null;
  sort_order: number;
  learning_submissions: {
    missions: { code: string; day_number: number } | null;
  } | null;
  contribution_awards: {
    tier: string;
    pull_requests: { number: number; title: string } | null;
  } | null;
  projects: { name: string } | null;
  assessment_submissions: {
    attempt_number: number;
    assessment_definitions: { title: string } | null;
  } | null;
}

interface PublicationRow {
  id: string;
  portfolio_item_id: string;
  status: PublicationStatus;
  consented_at: string;
  published_at: string | null;
  ended_at: string | null;
  end_reason: string | null;
  created_at: string;
}

const UNAVAILABLE_CONSENT_POLICY: ConsentPolicyState = {
  available: false,
  policyVersionId: null,
  reason: "Consent policy is not approved yet.",
};

function sourceTitle(row: ItemRow): string {
  switch (row.source_type) {
    case "learning_submission": {
      const mission = row.learning_submissions?.missions;
      return mission
        ? `${mission.code} · day ${mission.day_number}`
        : "Learning evidence";
    }
    case "contribution_award": {
      const pullRequest = row.contribution_awards?.pull_requests;
      return pullRequest
        ? `#${pullRequest.number} ${pullRequest.title}`
        : "Contribution award";
    }
    case "project":
      return row.projects?.name ?? "Project";
    case "assessment": {
      const definition = row.assessment_submissions?.assessment_definitions;
      return definition?.title ?? "Assessment submission";
    }
  }
}

export async function resolveActiveConsentPolicy(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<ConsentPolicyState> {
  const [{ data: policy, error: policyError }, { data: decision }] =
    await Promise.all([
      supabase
        .from("policies")
        .select("id, policy_versions(id, status, effective_from, effective_to)")
        .eq("key", "consent")
        .maybeSingle(),
      supabase
        .from("policy_decisions")
        .select("status")
        .eq("code", "D07")
        .maybeSingle(),
    ]);

  if (policyError) {
    return {
      available: false,
      policyVersionId: null,
      reason: "Could not verify the active consent policy right now.",
    };
  }

  if (decision && decision.status !== "resolved") {
    return {
      available: false,
      policyVersionId: null,
      reason:
        "Publication consent opens once Governance resolves decision D07.",
    };
  }

  const nowMs = Date.now();
  const versions = (policy?.policy_versions ?? []) as Array<{
    id: string;
    status: string;
    effective_from: string | null;
    effective_to: string | null;
  }>;

  const active = versions
    .filter((v) => {
      if (v.status !== "approved") return false;
      const start = v.effective_from ? Date.parse(v.effective_from) : null;
      const end = v.effective_to ? Date.parse(v.effective_to) : null;
      if (start !== null && start > nowMs) return false;
      if (end !== null && end <= nowMs) return false;
      return true;
    })
    .sort((a, b) => {
      const aStart = a.effective_from ? Date.parse(a.effective_from) : 0;
      const bStart = b.effective_from ? Date.parse(b.effective_from) : 0;
      return bStart - aStart;
    })[0];

  if (!active) {
    return {
      available: false,
      policyVersionId: null,
      reason:
        "Publication consent opens once an approved consent policy is active.",
    };
  }

  return {
    available: true,
    policyVersionId: active.id,
    reason: null,
  };
}

export async function getMyPortfolio(): Promise<MyPortfolioResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      portfolio: null,
      items: [],
      consentPolicy: UNAVAILABLE_CONSENT_POLICY,
      error: "Sign in to open your portfolio.",
    };
  }

  const [{ data: portfolioRow, error: portfolioError }, consentPolicy] =
    await Promise.all([
      supabase
        .from("portfolios")
        .select(
          "id, public_display_name, public_slug, headline, summary, updated_at",
        )
        .eq("user_id", user.id)
        .maybeSingle(),
      resolveActiveConsentPolicy(supabase),
    ]);

  if (portfolioError) {
    return {
      portfolio: null,
      items: [],
      consentPolicy,
      error: "Could not load your portfolio just now.",
    };
  }

  if (!portfolioRow) {
    return { portfolio: null, items: [], consentPolicy, error: null };
  }

  const { data: itemRows, error: itemsError } = await supabase
    .from("portfolio_items")
    .select(
      `
      id,
      source_type,
      learning_submission_id,
      contribution_award_id,
      project_id,
      assessment_submission_id,
      public_title,
      public_summary,
      sort_order,
      learning_submissions ( missions ( code, day_number ) ),
      contribution_awards ( tier, pull_requests ( number, title ) ),
      projects ( name ),
      assessment_submissions ( attempt_number, assessment_definitions ( title ) )
    `,
    )
    .eq("portfolio_id", portfolioRow.id)
    .order("sort_order", { ascending: true });

  const portfolioSummary: PortfolioSummary = {
    id: portfolioRow.id,
    publicDisplayName: portfolioRow.public_display_name,
    publicSlug: portfolioRow.public_slug,
    headline: portfolioRow.headline,
    summary: portfolioRow.summary,
    updatedAt: portfolioRow.updated_at,
  };

  if (itemsError) {
    return {
      portfolio: portfolioSummary,
      items: [],
      consentPolicy,
      error: "Could not load your portfolio items just now.",
    };
  }

  const rows = (itemRows ?? []) as unknown as ItemRow[];
  const itemIds = rows.map((row) => row.id);
  const publicationByItem = new Map<string, PortfolioPublicationView>();

  if (itemIds.length > 0) {
    const { data: publicationRows } = await supabase
      .from("portfolio_publications")
      .select(
        "id, portfolio_item_id, status, consented_at, published_at, ended_at, end_reason, created_at",
      )
      .in("portfolio_item_id", itemIds)
      .order("created_at", { ascending: false });

    for (const pub of (publicationRows ?? []) as PublicationRow[]) {
      const existing = publicationByItem.get(pub.portfolio_item_id);
      if (existing && isPublicationActive(existing)) {
        continue;
      }
      if (!existing || isPublicationActive(pub)) {
        publicationByItem.set(pub.portfolio_item_id, {
          id: pub.id,
          status: pub.status,
          consentedAt: pub.consented_at,
          publishedAt: pub.published_at,
          endedAt: pub.ended_at,
          endReason: pub.end_reason,
        });
      }
    }
  }

  return {
    portfolio: portfolioSummary,
    items: rows.map((row) => ({
      id: row.id,
      sourceId: row[sourceColumnFor(row.source_type)] ?? "",
      sourceType: row.source_type,
      sourceLabel: describeSourceType(row.source_type),
      sourceTitle: sourceTitle(row),
      publicTitle: row.public_title,
      publicSummary: row.public_summary,
      sortOrder: row.sort_order,
      publication: publicationByItem.get(row.id) ?? null,
    })),
    consentPolicy,
    error: null,
  };
}
