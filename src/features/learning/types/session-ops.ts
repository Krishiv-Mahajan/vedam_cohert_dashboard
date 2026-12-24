import type { Database } from "@/types/database";
import type { SessionStatus } from "./roadmap";
import type { SpeakerKind, SpeakerStatus } from "./sessions";

export type { SessionStatus, SpeakerKind, SpeakerStatus };
export type AttendanceStatus = Database["public"]["Enums"]["attendance_status"];

export interface SessionSpeakerOpsItem {
  id: string;
  sessionId: string;
  displayName: string;
  kind: SpeakerKind;
  status: SpeakerStatus;
  publicBio: string | null;
  isBackup: boolean;
  confirmedAt: string | null;
  confirmedBy: string | null;
}

export interface SessionSpeakerPrivateDetails {
  sessionId: string;
  venueDetails: string | null;
  avRequirements: string | null;
  accessibilityNotes: string | null;
  travelNotes: string | null;
  speakerContact: string | null;
  paymentNotes: string | null;
  backupPractical: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface SessionResourceOpsItem {
  id: string;
  sessionId: string;
  title: string;
  url: string | null;
  storagePath: string | null;
  isRecording: boolean;
  recordingConsentConfirmedBy: string | null;
  publishedAt: string | null;
}

export interface SessionOpsItem {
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
  recordingUrl: string | null;
  changeReason: string | null;
  trackId: string | null;
  trackName: string | null;
  trackCode: string | null;
  speakers: SessionSpeakerOpsItem[];
  logistics: SessionSpeakerPrivateDetails | null;
  resources: SessionResourceOpsItem[];
  attendanceCount: number;
  readinessChecklist: {
    objectivesReady: boolean;
    locationReady: boolean;
    speakerConfirmed: boolean;
    logisticsReady: boolean;
    recordingConsentReady: boolean;
    isBackupPracticalActive: boolean;
  };
}

export interface SessionOpsDashboardData {
  cohort: {
    id: string;
    name: string;
    code: string;
    status: Database["public"]["Enums"]["cohort_status"];
  };
  totalSessions: number;
  confirmedCount: number;
  proposedCount: number;
  cancelledCount: number;
  backupActiveCount: number;
  sessions: SessionOpsItem[];
}

export interface UpdateSessionLogisticsInput {
  sessionId: string;
  title?: string;
  objectives?: string | null;
  locationLabel?: string | null;
  asyncAlternativeUrl?: string | null;
  recordingConsent?: boolean;
  recordingUrl?: string | null;
  // Private Logistics (OPS / FIN only)
  venueDetails?: string | null;
  avRequirements?: string | null;
  accessibilityNotes?: string | null;
  travelNotes?: string | null;
  speakerContact?: string | null;
  paymentNotes?: string | null;
  backupPractical?: string | null;
}

export interface UpdateSpeakerLogisticsInput {
  sessionId: string;
  speakerId?: string; // if updating existing or empty if adding
  displayName: string;
  kind: SpeakerKind;
  status: SpeakerStatus;
  publicBio?: string | null;
  isBackup?: boolean;
}

export interface ActivateBackupPracticalInput {
  sessionId: string;
  backupTopic: string;
  instructorDetails: string;
  reason?: string;
}

export interface RescheduleSessionInput {
  sessionId: string;
  newDayNumber: number;
  scheduledStart: string; // ISO
  scheduledEnd: string; // ISO
  changeReason: string;
}

export interface CreateSessionInput {
  cohortId: string;
  code: string;
  title: string;
  dayNumber: number;
  audience: Database["public"]["Enums"]["content_audience"];
  status: "draft" | "proposed" | "scheduled";
  objectives?: string | null;
  locationLabel?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
}
