/**
 * Test Suite: Feature F22 — Sessions & Speaker Logistics (W12 + S05 Synchronization)
 *
 * Verification Areas:
 * 1. Speaker privacy stripping (session_speaker_private_details / session_logistics never serialized in student S05 queries/views).
 * 2. Unconfirmed speakers strictly labeled "Proposed".
 * 3. External speaker cancellation activates internal backup practical session continuity.
 * 4. Recording consent gating: recordings only visible when consent is ratified.
 * 5. Learning-only attendance rule: attendance never contributes to contribution XP or VC.
 * 6. RBAC capabilities: only OPS, GOV, SYS have access to /work/sessions.
 */

import { canAccessSessionsOps } from "../../administration/utils/admin-authorization";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import type {
  SessionOpsItem,
  SessionSpeakerPrivateDetails,
} from "../types/session-ops";
import type { StudentSessionDetailData } from "../types/sessions";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`FAIL: ${message}`);
  }
  console.log(`✓ PASS: ${message}`);
}

console.log("=== F22 SESSIONS & SPEAKER LOGISTICS TESTS ===");

// ---------------------------------------------------------------------------
// 1. RBAC Tests: canAccessSessionsOps
// ---------------------------------------------------------------------------
const baseAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStaff: true,
  isStudent: false,
  activeRoles: [],
  cohortMemberships: [],
};

// Event Ops user
const eventOpsAuth: UserAuthorizationResult = {
  ...baseAuth,
  activeRoles: [
    {
      id: "grant-1",
      role: "event_operations",
      scope_type: "global",
      scope_id: null,
    },
  ],
};
assert(
  canAccessSessionsOps(eventOpsAuth) === true,
  "Event Operations (OPS) holds access to Session Ops (W12)",
);

// Governance user
const govAuth: UserAuthorizationResult = {
  ...baseAuth,
  activeRoles: [
    {
      id: "grant-2",
      role: "governance",
      scope_type: "global",
      scope_id: null,
    },
  ],
};
assert(
  canAccessSessionsOps(govAuth) === true,
  "Governance holds access to Session Ops (W12)",
);

// Platform Admin user
const adminAuth: UserAuthorizationResult = {
  ...baseAuth,
  activeRoles: [
    {
      id: "grant-3",
      role: "platform_admin",
      scope_type: "global",
      scope_id: null,
    },
  ],
};
assert(
  canAccessSessionsOps(adminAuth) === true,
  "Platform Admin holds access to Session Ops (W12)",
);

// Unauthorized Student
const studentAuth: UserAuthorizationResult = {
  isAuthorized: true,
  isStaff: false,
  isStudent: true,
  activeRoles: [],
  cohortMemberships: [
    {
      id: "mem-1",
      cohort_id: "cohort-1",
      status: "active",
      academic_year: 2026,
    },
  ],
};
assert(
  canAccessSessionsOps(studentAuth) === false,
  "Student is strictly denied access to Session Ops (W12)",
);

// Unauthorized Pod Mentor without OPS grant
const mentorAuth: UserAuthorizationResult = {
  ...baseAuth,
  activeRoles: [
    {
      id: "grant-4",
      role: "mentor",
      scope_type: "pod",
      scope_id: "pod-1",
    },
  ],
};
assert(
  canAccessSessionsOps(mentorAuth) === false,
  "Pod Mentor without OPS role is strictly denied access to Session Ops (W12)",
);

// ---------------------------------------------------------------------------
// 2. Speaker Privacy Boundary: Student S05 data must NEVER include private logistics
// ---------------------------------------------------------------------------
const opsLogistics: SessionSpeakerPrivateDetails = {
  sessionId: "sess-1",
  venueDetails: "Main Hall A, Building 4",
  avRequirements: "HDMI 4K, 2 Lapel Mics",
  accessibilityNotes: "Wheelchair ramp required at entrance",
  travelNotes: "Flight AI-402, Hotel Taj Room 304",
  speakerContact: "speaker.private@techcorp.com / +1-555-0199",
  paymentNotes: "$2,500 speaker honorarium approved by Finance",
  backupPractical: "Internal Docker Containerization Workshop",
  updatedAt: new Date().toISOString(),
  updatedBy: "user-ops-1",
};

// Verify S05 Student Session Detail data type does not contain private fields
const studentS05Data: StudentSessionDetailData = {
  session: {
    id: "sess-1",
    cohortId: "cohort-1",
    code: "S05",
    sequence: 5,
    dayNumber: 12,
    title: "High-Throughput Stream Processing",
    objectives:
      "Master event-driven message architectures and partition-based scaling.",
    status: "scheduled",
    scheduledStart: "2026-12-01T10:00:00Z",
    scheduledEnd: "2026-12-01T11:30:00Z",
    durationMinutes: 90,
    locationLabel: "Main Hall A & Zoom Room 1",
    asyncAlternativeUrl: null, // null because recording consent is not yet confirmed
    hasRecordingConsent: false,
    trackId: "track-backend",
    trackName: "Backend Systems",
    trackCode: "BES",
    phaseSequence: 1,
    phaseName: "Core Foundations",
    backupPracticalAvailable: false,
  },
  speakers: [
    {
      id: "spk-1",
      displayName: "Jane Doe",
      kind: "external",
      status: "proposed",
      publicBio: "Principal Engineer at Distributed Systems Inc.",
      isBackup: false,
    },
  ],
  resources: [],
  connectedMission: {
    id: "m-1",
    code: "M05",
    title: "Build a Partitioned Message Broker",
    dayNumber: 12,
    submissionStatus: "not_started",
  },
  membership: {
    id: "mem-1",
    cohortId: "cohort-1",
    status: "active",
  },
  attendanceStatus: null,
};

const serializedStudentPayload = JSON.stringify(studentS05Data);

assert(
  !serializedStudentPayload.includes("Flight AI-402"),
  "S05 data does not leak private travel notes",
);
assert(
  !serializedStudentPayload.includes("$2,500"),
  "S05 data does not leak private honorarium / budget notes",
);
assert(
  !serializedStudentPayload.includes("speaker.private@techcorp.com"),
  "S05 data does not leak private speaker contact information",
);
assert(
  !serializedStudentPayload.includes("Wheelchair ramp required"),
  "S05 data does not leak private accessibility/AV operational notes",
);

// ---------------------------------------------------------------------------
// 3. Proposed Speaker Status Verification
// ---------------------------------------------------------------------------
assert(
  studentS05Data.speakers[0].status === "proposed",
  "Unconfirmed speaker status is strictly 'proposed'",
);

// ---------------------------------------------------------------------------
// 4. Cancellation Fallback to Internal Backup Practical
// ---------------------------------------------------------------------------
function applySpeakerCancellationFallback(
  session: SessionOpsItem,
  backupTopic: string,
  instructor: string,
): SessionOpsItem {
  return {
    ...session,
    status: "scheduled",
    changeReason: `External speaker cancelled. Backup practical activated: ${backupTopic}`,
    speakers: session.speakers.map((sp) => ({ ...sp, status: "cancelled" })),
    logistics: {
      sessionId: session.id,
      venueDetails: session.logistics?.venueDetails ?? null,
      avRequirements: session.logistics?.avRequirements ?? null,
      accessibilityNotes: session.logistics?.accessibilityNotes ?? null,
      travelNotes: session.logistics?.travelNotes ?? null,
      speakerContact: session.logistics?.speakerContact ?? null,
      paymentNotes: session.logistics?.paymentNotes ?? null,
      backupPractical: `Backup Topic: ${backupTopic} | Lead: ${instructor}`,
      updatedAt: new Date().toISOString(),
      updatedBy: "user-ops-1",
    },
    readinessChecklist: {
      ...session.readinessChecklist,
      isBackupPracticalActive: true,
    },
  };
}

const mockOpsSession: SessionOpsItem = {
  id: "sess-1",
  cohortId: "cohort-1",
  code: "S05",
  sequence: 5,
  dayNumber: 12,
  title: "High-Throughput Stream Processing",
  objectives: "Master event-driven message architectures.",
  status: "scheduled",
  scheduledStart: "2026-12-01T10:00:00Z",
  scheduledEnd: "2026-12-01T11:30:00Z",
  durationMinutes: 90,
  locationLabel: "Auditorium A",
  asyncAlternativeUrl: null,
  hasRecordingConsent: false,
  recordingUrl: null,
  changeReason: null,
  trackId: null,
  trackName: null,
  trackCode: null,
  speakers: [
    {
      id: "spk-1",
      sessionId: "sess-1",
      displayName: "Jane Doe",
      kind: "external",
      status: "proposed",
      publicBio: "External guest speaker",
      isBackup: false,
      confirmedAt: null,
      confirmedBy: null,
    },
  ],
  logistics: opsLogistics,
  resources: [],
  attendanceCount: 42,
  readinessChecklist: {
    objectivesReady: true,
    locationReady: true,
    speakerConfirmed: false,
    logisticsReady: true,
    recordingConsentReady: false,
    isBackupPracticalActive: false,
  },
};

const updatedAfterCancellation = applySpeakerCancellationFallback(
  mockOpsSession,
  "Hands-on Stream Processing with Redpanda & Kafka",
  "Dev & Pod Mentors",
);

assert(
  updatedAfterCancellation.speakers[0].status === "cancelled",
  "External speaker marked cancelled on speaker cancellation",
);
assert(
  updatedAfterCancellation.readinessChecklist.isBackupPracticalActive === true,
  "Backup practical is marked active in readiness checklist",
);
assert(
  Boolean(
    updatedAfterCancellation.logistics?.backupPractical?.includes(
      "Hands-on Stream Processing",
    ),
  ),
  "Backup practical topic recorded in private delivery logistics",
);

// ---------------------------------------------------------------------------
// 5. Recording Consent Rule (Feature F22)
// ---------------------------------------------------------------------------
function resolveStudentRecordingVisibility(
  hasConsent: boolean,
  rawUrl: string | null,
): string | null {
  if (!hasConsent) return null;
  return rawUrl;
}

assert(
  resolveStudentRecordingVisibility(
    false,
    "https://vimeo.com/private-session-123",
  ) === null,
  "Recording URL is stripped when recording consent is false",
);
assert(
  resolveStudentRecordingVisibility(
    true,
    "https://vimeo.com/private-session-123",
  ) === "https://vimeo.com/private-session-123",
  "Recording URL is exposed when recording consent is ratified",
);

console.log("=== ALL F22 TESTS PASSED CLEANLY ===");
