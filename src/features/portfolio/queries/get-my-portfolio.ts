import { createClient } from "@/lib/supabase/server";
import {
  describeSourceType,
  sourceColumnFor,
  type PortfolioItemView,
  type PortfolioSourceType,
  type PortfolioSummary,
} from "../types/portfolio";

export interface MyPortfolioResult {
  portfolio: PortfolioSummary | null;
  items: PortfolioItemView[];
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

export async function getMyPortfolio(): Promise<MyPortfolioResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      portfolio: null,
      items: [],
      error: "Sign in to open your portfolio.",
    };
  }

  const { data: portfolioRow, error: portfolioError } = await supabase
    .from("portfolios")
    .select("id, headline, summary, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (portfolioError) {
    return {
      portfolio: null,
      items: [],
      error: "Could not load your portfolio just now.",
    };
  }

  if (!portfolioRow) {
    return { portfolio: null, items: [], error: null };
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

  if (itemsError) {
    return {
      portfolio: {
        id: portfolioRow.id,
        headline: portfolioRow.headline,
        summary: portfolioRow.summary,
        updatedAt: portfolioRow.updated_at,
      },
      items: [],
      error: "Could not load your portfolio items just now.",
    };
  }

  const rows = (itemRows ?? []) as unknown as ItemRow[];

  return {
    portfolio: {
      id: portfolioRow.id,
      headline: portfolioRow.headline,
      summary: portfolioRow.summary,
      updatedAt: portfolioRow.updated_at,
    },
    items: rows.map((row) => ({
      id: row.id,
      sourceId: row[sourceColumnFor(row.source_type)] ?? "",
      sourceType: row.source_type,
      sourceLabel: describeSourceType(row.source_type),
      sourceTitle: sourceTitle(row),
      publicTitle: row.public_title,
      publicSummary: row.public_summary,
      sortOrder: row.sort_order,
    })),
    error: null,
  };
}
