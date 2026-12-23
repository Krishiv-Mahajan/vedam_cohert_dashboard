import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type {
  DiagnosticAttemptSummary,
  LearningMissionDiagnosticsData,
  MissionDiagnosticHandoffStatus,
  PathwayAssignmentSummary,
} from "../types/diagnostics";

/**
 * Pure helper deriving the learner-facing F04 handoff status from the active
 * readiness pathway assignment and the latest diagnostic attempt.
 *
 * Precedence:
 * 1. An active pathway assignment (when explicitly set) reflects the learner's
 *    current readiness route.
 * 2. Otherwise, derive status from the latest diagnostic attempt.
 * 3. Low readiness ("foundation") always signals support, never exclusion.
 */
export function deriveMissionDiagnosticsStatus(
  activePathway: PathwayAssignmentSummary | null,
  latestAttempt: DiagnosticAttemptSummary | null,
): MissionDiagnosticHandoffStatus {
  if (activePathway?.pathway === "accelerated") {
    return "assessed_accelerated";
  }
  if (activePathway?.pathway === "foundation") {
    return "assessed_foundation";
  }
  if (!latestAttempt) {
    return "not_started";
  }
  if (latestAttempt.status === "draft") {
    return "draft_in_progress";
  }
  if (latestAttempt.status === "submitted") {
    return "awaiting_review";
  }
  if (latestAttempt.recommendedPathway === "accelerated") {
    return "assessed_accelerated";
  }
  return "assessed_foundation";
}

/**
 * Read-only query surfacing F04 diagnostic & readiness pathway state inside
 * Module 03 Learning (/app/roadmap).
 *
 * Uses the caller's cookie-scoped Supabase client (RLS enforces ownership).
 * Never mutates onboarding diagnostic records owned by Module 02 Identity.
 */
export async function getLearningDiagnostics(
  supabase: SupabaseClient<Database>,
  membershipId: string,
): Promise<{
  data: LearningMissionDiagnosticsData | null;
  error: string | null;
}> {
  const [
    { data: attempts, error: attemptsError },
    { data: pathwayRow, error: pathwayError },
  ] = await Promise.all([
    supabase
      .from("diagnostic_attempts")
      .select(
        "id, attempt_number, status, recommended_pathway, feedback, reattempt_plan, submitted_at, assessed_at",
      )
      .eq("membership_id", membershipId)
      .order("attempt_number", { ascending: false }),
    supabase
      .from("pathway_assignments")
      .select("id, pathway, reason, diagnostic_attempt_id, started_at")
      .eq("membership_id", membershipId)
      .is("ended_at", null)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (attemptsError || pathwayError) {
    return {
      data: null,
      error:
        attemptsError?.message ||
        pathwayError?.message ||
        "Unable to load diagnostic readiness status.",
    };
  }

  const attemptRows = attempts ?? [];
  const latestRow = attemptRows[0] ?? null;

  const latestAttempt: DiagnosticAttemptSummary | null = latestRow
    ? {
        id: latestRow.id,
        attemptNumber: latestRow.attempt_number,
        status: latestRow.status,
        recommendedPathway: latestRow.recommended_pathway,
        feedback: latestRow.feedback,
        reattemptPlan: latestRow.reattempt_plan,
        submittedAt: latestRow.submitted_at,
        assessedAt: latestRow.assessed_at,
      }
    : null;

  const activePathway: PathwayAssignmentSummary | null = pathwayRow
    ? {
        id: pathwayRow.id,
        pathway: pathwayRow.pathway,
        reason: pathwayRow.reason,
        diagnosticAttemptId: pathwayRow.diagnostic_attempt_id,
        startedAt: pathwayRow.started_at,
      }
    : null;

  return {
    data: {
      membershipId,
      handoffStatus: deriveMissionDiagnosticsStatus(
        activePathway,
        latestAttempt,
      ),
      activePathway,
      latestAttempt,
      attemptsCount: attemptRows.length,
      hasReattemptPlan: Boolean(latestAttempt?.reattemptPlan?.trim()),
    },
    error: null,
  };
}
