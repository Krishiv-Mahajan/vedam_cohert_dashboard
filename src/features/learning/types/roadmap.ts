/**
 * F05 Learning & Curriculum Roadmap Types
 *
 * Source: Vedam Feature Book (F05 Follow the roadmap and sessions),
 * Blueprint (00 Read Me, 02 Sessions, 03 Daily Missions, 04 Track Matrix).
 */

import type { Database } from "@/types/database";

export const WORKLOAD_DEFAULT_MINUTES_PER_WEEK = 390;
export const TOTAL_PLANNED_CURRICULUM_DAYS = 180;
export const TOTAL_PLANNED_SESSIONS = 26;

export type SessionStatus = Database["public"]["Enums"]["session_status"];

export type MissionKind = Database["public"]["Enums"]["mission_kind"];

export type MissionDifficulty =
  Database["public"]["Enums"]["mission_difficulty"];

export type LearningSubmissionStatus =
  Database["public"]["Enums"]["learning_submission_status"] | "not_started";

export type MembershipStatus = Database["public"]["Enums"]["membership_status"];

export interface PrimaryTrackInfo {
  trackId: string;
  trackCode: string;
  trackName: string;
  trackSummary: string | null;
  isPlaced: boolean;
}

export interface CalendarPauseInfo {
  id: string;
  startDate: string; // YYYY-MM-DD (first day paused)
  endDate: string; // YYYY-MM-DD (exclusive upper bound from Postgres daterange)
  inclusiveEndDate: string; // YYYY-MM-DD (final inclusive day paused)
  resumesDate: string; // YYYY-MM-DD (date curriculum instruction resumes)
  reason: string;
  isActiveNow: boolean;
  isPast: boolean;
  isFuture: boolean;
  durationDays: number;
}

export interface CurriculumPhase {
  id: string;
  sequence: number;
  name: string;
  summary: string | null;
  startDay: number;
  endDay: number;
  isCurrent: boolean;
  isCompleted: boolean;
  isUpcoming: boolean;
  progressPercent: number;
  daysCount: number;
}

export interface CurriculumDayItem {
  id: string;
  dayNumber: number;
  phaseSequence: number;
  title: string;
  plannedMinutes: number;
  notes: string | null;
  calendarDate: string | null; // ISO YYYY-MM-DD when calendar is approved
  isCurrent: boolean;
  isPast: boolean;
  isUpcoming: boolean;
  isPaused: boolean;
  pauseReason: string | null;
}

export interface LearningSessionItem {
  id: string;
  code: string; // S01..S26
  sequence: number;
  dayNumber: number;
  title: string;
  objectives: string | null;
  trackId: string | null;
  trackName: string | null;
  status: SessionStatus;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  locationLabel: string | null;
  asyncAlternativeUrl: string | null;
  isNextUpcoming: boolean;
  isDelivered: boolean;
  hasAsyncCatchup: boolean;
}

export interface DailyFocusMission {
  id: string;
  code: string;
  dayNumber: number;
  title: string;
  objective: string | null;
  difficulty: MissionDifficulty;
  estimatedMinutes: number | null;
  starterUrl: string | null;
  kind: MissionKind;
  submissionStatus: LearningSubmissionStatus;
  submissionAcceptedAt: string | null;
}

export interface CatchUpOptions {
  hasCatchUpNeeded: boolean;
  missedSessionsWithAsync: LearningSessionItem[];
  pendingPastMissions: DailyFocusMission[];
  totalCatchUpItemsCount: number;
}

export interface StudentLearningOverview {
  cohortId: string;
  cohortName: string;
  cohortCode: string;
  membershipId: string;
  membershipStatus: MembershipStatus;
  primaryTrack: PrimaryTrackInfo | null;
  currentDayNumber: number; // 0 if pre-launch, 1..180 active, >180 finished
  totalPlannedDays: number;
  totalPlannedSessions: number;
  calendarStartDate: string | null;
  calendarTimezone: string;
  currentPhase: CurriculumPhase | null;
  phases: CurriculumPhase[];
  dailyFocusMission: DailyFocusMission | null;
  nextSession: LearningSessionItem | null;
  activePause: CalendarPauseInfo | null;
  isPreLaunch: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  weeklyWorkloadMinutes: number;
  catchUpOptions: CatchUpOptions;
  overallProgressPercent: number;
  daysRemaining: number;
}

export interface RoadmapPhaseWithDetails extends CurriculumPhase {
  days: CurriculumDayItem[];
  sessions: LearningSessionItem[];
  missions: DailyFocusMission[];
}

export interface StudentRoadmapData {
  cohortId: string;
  cohortName: string;
  cohortCode: string;
  membershipId: string;
  primaryTrack: PrimaryTrackInfo | null;
  currentDayNumber: number;
  currentPhase: CurriculumPhase | null;
  phases: RoadmapPhaseWithDetails[];
  calendarPauses: CalendarPauseInfo[];
  totalSessionsCount: number;
  deliveredSessionsCount: number;
  weeklyWorkloadReference: number;
  activePause: CalendarPauseInfo | null;
  isPreLaunch: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  overallProgressPercent: number;
}
