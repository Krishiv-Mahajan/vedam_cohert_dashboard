import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { deriveMissionDiagnosticsStatus } from "../queries/get-learning-diagnostics";
import type {
  DiagnosticAttemptSummary,
  PathwayAssignmentSummary,
} from "../types/diagnostics";

function makeAttempt(
  overrides: Partial<DiagnosticAttemptSummary> = {},
): DiagnosticAttemptSummary {
  return {
    id: "attempt-1",
    attemptNumber: 1,
    status: "draft",
    recommendedPathway: null,
    feedback: null,
    reattemptPlan: null,
    submittedAt: null,
    assessedAt: null,
    ...overrides,
  };
}

function makePathway(
  pathway: "foundation" | "accelerated",
): PathwayAssignmentSummary {
  return {
    id: "pathway-1",
    pathway,
    reason: "Initial diagnostic review",
    diagnosticAttemptId: "attempt-1",
    startedAt: "2026-12-01T00:00:00Z",
  };
}

describe("F04 Mission Diagnostics handoff status (03 Learning)", () => {
  it("returns not_started when neither pathway nor attempt exists", () => {
    assert.equal(deriveMissionDiagnosticsStatus(null, null), "not_started");
  });

  it("returns draft_in_progress for unsubmitted drafts", () => {
    assert.equal(
      deriveMissionDiagnosticsStatus(null, makeAttempt({ status: "draft" })),
      "draft_in_progress",
    );
  });

  it("returns awaiting_review for submitted attempts awaiting assessment", () => {
    assert.equal(
      deriveMissionDiagnosticsStatus(
        null,
        makeAttempt({
          status: "submitted",
          submittedAt: "2026-12-02T00:00:00Z",
        }),
      ),
      "awaiting_review",
    );
  });

  it("returns assessed_foundation / assessed_accelerated from assessed attempt recommendations", () => {
    assert.equal(
      deriveMissionDiagnosticsStatus(
        null,
        makeAttempt({
          status: "assessed",
          recommendedPathway: "foundation",
          assessedAt: "2026-12-03T00:00:00Z",
        }),
      ),
      "assessed_foundation",
    );
    assert.equal(
      deriveMissionDiagnosticsStatus(
        null,
        makeAttempt({
          status: "assessed",
          recommendedPathway: "accelerated",
          assessedAt: "2026-12-03T00:00:00Z",
        }),
      ),
      "assessed_accelerated",
    );
  });

  it("prefers active pathway assignment over latest unassessed reattempt draft", () => {
    assert.equal(
      deriveMissionDiagnosticsStatus(
        makePathway("foundation"),
        makeAttempt({ attemptNumber: 2, status: "draft" }),
      ),
      "assessed_foundation",
    );
    assert.equal(
      deriveMissionDiagnosticsStatus(
        makePathway("accelerated"),
        makeAttempt({ attemptNumber: 2, status: "submitted" }),
      ),
      "assessed_accelerated",
    );
  });
});
