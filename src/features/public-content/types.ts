import type { Database } from "@/types/database";

export type TrackRow = Database["public"]["Tables"]["tracks"]["Row"];
export type CohortRow = Database["public"]["Tables"]["cohorts"]["Row"];
export type CohortPhaseRow =
  Database["public"]["Tables"]["cohort_phases"]["Row"];
export type SessionRow = Database["public"]["Tables"]["sessions"]["Row"];
export type SessionSpeakerRow =
  Database["public"]["Tables"]["session_speakers"]["Row"];
export type SessionResourceRow =
  Database["public"]["Tables"]["session_resources"]["Row"];
export type ContentItemRow =
  Database["public"]["Tables"]["content_items"]["Row"];
export type ContentVersionRow =
  Database["public"]["Tables"]["content_versions"]["Row"];

export interface PublicTrackSummary {
  id: string;
  code: string;
  name: string;
  summary: string | null;
  sortOrder: number;
}

export interface PublicPhaseSummary {
  id: string;
  sequence: number;
  name: string;
  summary: string | null;
  startDay: number;
  endDay: number;
}

export interface PublicSpeakerSummary {
  id: string;
  displayName: string;
  kind: "internal" | "external";
  status: "proposed" | "confirmed" | "cancelled";
  publicBio: string | null;
}

export interface PublicSessionResourceSummary {
  id: string;
  title: string;
  url: string | null;
  isRecording: boolean;
}

export interface PublicSessionSummary {
  id: string;
  code: string;
  sequence: number;
  dayNumber: number;
  title: string;
  objectives: string | null;
  status: "draft" | "proposed" | "scheduled" | "delivered" | "cancelled";
  scheduledStart: string | null;
  scheduledEnd: string | null;
  locationLabel: string | null;
  trackName: string | null;
  speakers: PublicSpeakerSummary[];
  resources: PublicSessionResourceSummary[];
}

export interface ProgrammeOverviewData {
  cohortName: string;
  intakeNumber: number;
  plannedDays: number;
  plannedSessions: number;
  eligibleAcademicYears: number[];
  hasApprovedCalendar: boolean;
  calendarStartDate: string | null;
  phases: PublicPhaseSummary[];
  tracks: PublicTrackSummary[];
}

// Module 08 Consented Showcase & Recognition Projections
export interface ConsentedPortfolioItem {
  id: string;
  portfolioId: string;
  sourceType:
    "learning_submission" | "contribution_award" | "project" | "assessment";
  publicTitle: string;
  publicSummary: string | null;
  authorDisplayName: string | null;
  authorHeadline: string | null;
  authorSlug: string | null;
}

export interface ConsentedLeaderboardEntry {
  rank: number;
  displayName: string | null;
  xp: number;
}

export interface ConsentedRecognitionData {
  periodName: string | null;
  entries: ConsentedLeaderboardEntry[];
  showcaseItems: ConsentedPortfolioItem[];
}

export function resolveShowcaseLeaderboardEmptyState(
  periodName: string | null,
): { heading: string; description: string } {
  const trimmed = periodName?.trim() ?? "";
  if (trimmed.length === 0) {
    return {
      heading: "No recognition period published yet",
      description:
        "Verified contribution rankings will appear here once a public recognition period is published and participants opt in.",
    };
  }

  return {
    heading: `No public entries for ${trimmed} yet`,
    description:
      "Rankings update as contribution reviews are verified and participants activate public recognition consent.",
  };
}
