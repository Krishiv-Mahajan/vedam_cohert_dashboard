/**
 * S04 / S05 Learning Sessions Types
 *
 * Source: Feature Book F05 (Follow the roadmap and sessions),
 * Feature F22 (Student & Speaker Privacy Guardrails).
 *
 * Architecture Invariant:
 * Never expose private speaker logistics (phone, email, honorarium, travel) to students.
 * Only confirmed speakers have confirmed status; unconfirmed show 'proposed'.
 * Async recordings render ONLY when recording_consent = true.
 */

import type { Database } from "@/types/database";
import type {
  CalendarPauseInfo,
  CurriculumPhase,
  LearningSessionItem,
  PrimaryTrackInfo,
  SessionStatus,
} from "./roadmap";

export type SpeakerKind = Database["public"]["Enums"]["speaker_kind"];
export type SpeakerStatus = Database["public"]["Enums"]["speaker_status"];

export interface SessionSpeakerPublicItem {
  id: string;
  displayName: string;
  kind: SpeakerKind;
  status: SpeakerStatus;
  publicBio: string | null;
  isBackup: boolean;
}

export interface SessionResourceItem {
  id: string;
  title: string;
  url: string | null;
  storagePath: string | null;
  isRecording: boolean;
  hasRecordingConsent: boolean;
  publishedAt: string | null;
}

export interface StudentSessionScheduleItem extends LearningSessionItem {
  durationMinutes: number; // calculated from scheduledStart and scheduledEnd or fallback
  speakers: SessionSpeakerPublicItem[];
  hasConfirmedSpeaker: boolean;
  isCancelled: boolean;
  backupPracticalAvailable: boolean;
  phaseSequence: number;
}

export interface StudentSessionsIndexData {
  cohortId: string;
  cohortName: string;
  cohortCode: string;
  membershipId: string;
  primaryTrack: PrimaryTrackInfo | null;
  currentDayNumber: number;
  totalSessionsCount: number;
  deliveredSessionsCount: number;
  activePause: CalendarPauseInfo | null;
  isPreLaunch: boolean;
  isPaused: boolean;
  currentPhase: CurriculumPhase | null;
  phases: CurriculumPhase[];
  sessions: StudentSessionScheduleItem[];
  upcomingSessions: StudentSessionScheduleItem[];
  completedSessions: StudentSessionScheduleItem[];
}

export interface StudentSessionDetailData {
  session: {
    id: string;
    cohortId: string;
    code: string;
    sequence: number;
    dayNumber: number;
    title: string;
    objectives: string | null;
    status: SessionStatus;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    durationMinutes: number;
    locationLabel: string | null;
    asyncAlternativeUrl: string | null;
    hasRecordingConsent: boolean;
    trackId: string | null;
    trackName: string | null;
    trackCode: string | null;
    phaseSequence: number;
    phaseName: string;
    backupPracticalAvailable: boolean;
  };
  speakers: SessionSpeakerPublicItem[];
  resources: SessionResourceItem[];
  connectedMission: {
    id: string;
    code: string;
    title: string;
    dayNumber: number;
    submissionStatus: string;
  } | null;
  membership: {
    id: string;
    cohortId: string;
    status: Database["public"]["Enums"]["membership_status"];
  };
  attendanceStatus: string | null;
}
