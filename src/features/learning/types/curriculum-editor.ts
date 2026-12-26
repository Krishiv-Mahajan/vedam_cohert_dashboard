export interface CurriculumTrack {
  id: string;
  name: string;
  code: string;
  summary?: string | null;
}

export interface CurriculumMissionVersion {
  id: string;
  mission_id: string;
  version_number: number;
  status: "draft" | "in_review" | "published" | "superseded" | "withdrawn";
  title: string;
  objective: string | null;
  build_target: string | null;
  failure_case: string | null;
  evidence_requirements: string | null;
  starter_url: string | null;
  difficulty: "foundation" | "standard" | "stretch";
  estimated_minutes: number | null;
  due_day_number: number | null;
  change_reason: string | null;
  drafted_by: string;
  published_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CurriculumMissionItem {
  id: string;
  cohort_id: string;
  code: string;
  day_number: number;
  track_id: string | null;
  track?: CurriculumTrack | null;
  session_id: string | null;
  session_title?: string | null;
  kind: "required" | "elective" | "catch_up";
  created_by: string | null;
  created_at: string;
  updated_at: string;
  versions: CurriculumMissionVersion[];
  activeVersion: CurriculumMissionVersion | null;
  publishedVersion: CurriculumMissionVersion | null;
  prerequisiteIds: string[];
  submissionCount: number;
}

export interface CurriculumSessionItem {
  id: string;
  title: string;
  day_number: number;
  expected_duration_minutes: number;
  track_id: string | null;
}

export interface WeekWorkloadBudget {
  weekNumber: number;
  startDay: number;
  endDay: number;
  maxBudgetMinutes: number; // 390 for Weeks 1-25 (7 days), 360 for Week 26 (Days 176-180)
  totalPlannedMinutes: number;
  missionMinutes: number;
  sessionMinutes: number;
  isOverBudget: boolean;
  budgetStatus: "within_budget" | "at_capacity" | "over_budget";
  remainingMinutes: number;
}

export interface CurriculumEditorData {
  cohort: {
    id: string;
    name: string;
    code: string;
  };
  tracks: CurriculumTrack[];
  missions: CurriculumMissionItem[];
  sessions: CurriculumSessionItem[];
  userTracks: string[]; // Track IDs user is authorized for ('all' if curriculum_lead/governance/admin)
  isGlobalOrCohortLead: boolean;
}

export interface SaveCurriculumMissionInput {
  missionId?: string; // If null/empty, creates a new mission
  cohortId: string;
  code: string;
  dayNumber: number;
  trackId: string | null; // null = Common Readiness
  kind: "required" | "elective" | "catch_up";
  sessionId?: string | null;
  // Version fields
  title: string;
  objective: string;
  buildTarget?: string | null;
  deliberateFailureCase?: string | null;
  evidenceRequirements: string;
  starterUrl?: string | null;
  difficulty: "foundation" | "standard" | "stretch";
  estimatedMinutes: number;
  dueDayNumber?: number | null;
  changeReason?: string | null;
  prerequisiteMissionIds?: string[];
}

export interface PublishMissionVersionInput {
  versionId: string;
}
