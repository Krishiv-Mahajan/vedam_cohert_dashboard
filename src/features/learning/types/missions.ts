import type {
  LearningSubmissionStatus,
  MissionDifficulty,
  MissionKind,
  PrimaryTrackInfo,
} from "./roadmap";

export interface StudentMissionListItem {
  id: string;
  code: string;
  dayNumber: number;
  title: string;
  objective: string | null;
  difficulty: MissionDifficulty;
  estimatedMinutes: number | null;
  starterUrl: string | null;
  kind: MissionKind;
  trackId: string | null;
  trackName: string | null;
  submissionStatus: LearningSubmissionStatus;
  submissionAcceptedAt: string | null;
  submissionVersionNumber: number | null;
  hasExtendedDeadline: boolean;
  extendedDueAt: string | null;
  visibleReason: string | null;
  createdAt: string;
  prerequisites: {
    id: string;
    code: string;
    title: string;
    dayNumber: number;
    isAccepted: boolean;
  }[];
}

export interface StudentMissionsIndexData {
  cohortId: string;
  cohortName: string;
  cohortCode: string;
  membershipId: string;
  primaryTrack: PrimaryTrackInfo | null;
  currentDayNumber: number;
  totalMissionsCount: number;
  completedMissionsCount: number;
  actionRequiredMissions: StudentMissionListItem[];
  upcomingMissions: StudentMissionListItem[];
  completedMissions: StudentMissionListItem[];
  allMissions: StudentMissionListItem[];
}

export interface MissionPrerequisiteItem {
  id: string;
  code: string;
  title: string;
  dayNumber: number;
  isAccepted: boolean;
}
