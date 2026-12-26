/**
 * F04 Mission Diagnostics & Readiness Handoff Types (03 Learning)
 *
 * Reads onboarding diagnostic and pathway state owned by Identity (Krishiv)
 * so learners see their readiness pathway, feedback, and reattempt guidance
 * directly alongside the 180-day roadmap and ongoing missions.
 *
 * Ownership boundary (TEAM_DEVELOPMENT.md):
 * - Krishiv owns initial onboarding diagnostic submission & assessment writes.
 * - Arya owns learning progress & ongoing mission diagnostic visibility.
 */

import type { Database } from "@/types/database";

export type DiagnosticStatus = Database["public"]["Enums"]["diagnostic_status"];
export type ReadinessPathway = Database["public"]["Enums"]["readiness_pathway"];

export type MissionDiagnosticHandoffStatus =
  | "not_started"
  | "draft_in_progress"
  | "awaiting_review"
  | "assessed_foundation"
  | "assessed_accelerated";

export interface DiagnosticAttemptSummary {
  id: string;
  attemptNumber: number;
  status: DiagnosticStatus;
  recommendedPathway: ReadinessPathway | null;
  feedback: string | null;
  reattemptPlan: string | null;
  submittedAt: string | null;
  assessedAt: string | null;
}

export interface PathwayAssignmentSummary {
  id: string;
  pathway: ReadinessPathway;
  reason: string;
  diagnosticAttemptId: string | null;
  startedAt: string;
}

export interface LearningMissionDiagnosticsData {
  membershipId: string;
  handoffStatus: MissionDiagnosticHandoffStatus;
  activePathway: PathwayAssignmentSummary | null;
  latestAttempt: DiagnosticAttemptSummary | null;
  attemptsCount: number;
  hasReattemptPlan: boolean;
}
