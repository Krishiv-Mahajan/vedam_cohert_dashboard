"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type {
  DiagnosticAttempt,
  PathwayAssignment,
  SaveDiagnosticInput,
} from "../types/onboarding";
import { saveDiagnosticAttempt } from "../actions/save-diagnostic-attempt";
import { startDiagnosticReattempt } from "../actions/start-diagnostic-reattempt";

interface DiagnosticPracticalCardProps {
  membershipId: string;
  initialAttempt: DiagnosticAttempt | null;
  allAttempts?: DiagnosticAttempt[];
  activePathway: PathwayAssignment | null;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return dateStr;
  }
}

export function DiagnosticPracticalCard({
  membershipId,
  initialAttempt,
  allAttempts = [],
  activePathway,
}: DiagnosticPracticalCardProps) {
  const router = useRouter();

  const [gitEvidence, setGitEvidence] = useState(
    initialAttempt?.git_evidence || "",
  );
  const [codeEvidence, setCodeEvidence] = useState(
    initialAttempt?.code_evidence || "",
  );
  const [debuggingEvidence, setDebuggingEvidence] = useState(
    initialAttempt?.debugging_evidence || "",
  );

  const [attemptId, setAttemptId] = useState<string | null>(
    initialAttempt?.id || null,
  );
  const [attemptNumber, setAttemptNumber] = useState<number>(
    initialAttempt?.attempt_number || 1,
  );
  const [status, setStatus] = useState(initialAttempt?.status || "draft");
  const [submittedAt, setSubmittedAt] = useState(
    initialAttempt?.submitted_at || null,
  );

  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [reattemptLoading, setReattemptLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(
    null,
  );

  const isFrozen = status === "submitted" || status === "assessed";
  const isReattemptDraft = attemptNumber > 1 && status === "draft";

  // Identify historical attempts (any attempt other than the currently active one)
  const historyAttempts = allAttempts.filter((a) => a.id !== attemptId);

  // Find the most recent assessed attempt to show as feedback reference during reattempts
  const previousAssessedAttempt = allAttempts.find(
    (a) => a.status === "assessed" && a.id !== attemptId,
  );

  // Determine evidence completeness for the active attempt (Feature Book F04)
  const gitEvidenceProvided = Boolean(gitEvidence?.trim());
  const codeEvidenceProvided = Boolean(codeEvidence?.trim());
  const debuggingEvidenceProvided = Boolean(debuggingEvidence?.trim());
  const missingEvidenceCategories: string[] = [];
  if (!gitEvidenceProvided)
    missingEvidenceCategories.push("Git & Workflow Evidence");
  if (!codeEvidenceProvided)
    missingEvidenceCategories.push("Code Implementation Evidence");
  if (!debuggingEvidenceProvided)
    missingEvidenceCategories.push("Debugging Analysis");
  const isIncomplete = missingEvidenceCategories.length > 0;

  const handleSave = async (submit: boolean) => {
    if (saveState === "saving") return;
    setSaveState("saving");
    setErrorMessage(null);
    setFieldErrors({});

    const payload: SaveDiagnosticInput = {
      attempt_id: attemptId,
      membership_id: membershipId,
      git_evidence: gitEvidence.trim() || null,
      code_evidence: codeEvidence.trim() || null,
      debugging_evidence: debuggingEvidence.trim() || null,
      submit,
    };

    try {
      const res = await saveDiagnosticAttempt(payload);

      if (res.success && res.data) {
        setSaveState("saved");
        setAttemptId(res.data.id);
        setAttemptNumber(res.data.attempt_number);
        setStatus(res.data.status);
        setSubmittedAt(res.data.submitted_at);
        router.refresh();
        return;
      }

      setSaveState("error");
      setErrorMessage(res.error || "Failed to save diagnostic attempt.");
      if (res.fieldErrors) {
        setFieldErrors(res.fieldErrors);
      }
    } catch {
      setSaveState("error");
      setErrorMessage(
        "The save could not be confirmed. Your evidence is still in the form. Please try again.",
      );
    }
  };

  const handleStartReattempt = async () => {
    if (reattemptLoading) return;
    setReattemptLoading(true);
    setErrorMessage(null);

    const res = await startDiagnosticReattempt(membershipId);

    if (res.success && res.data) {
      setAttemptId(res.data.attempt_id);
      setAttemptNumber(res.data.attempt_number);
      setStatus(res.data.status);
      setSubmittedAt(null);
      setGitEvidence("");
      setCodeEvidence("");
      setDebuggingEvidence("");
      setSaveState("idle");
      setFieldErrors({});
      router.refresh();
    } else {
      setErrorMessage(res.error || "Failed to start diagnostic reattempt.");
    }
    setReattemptLoading(false);
  };

  return (
    <div className="space-y-8">
      {/* Active Practical Card */}
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
        {/* Header */}
        <div className="flex flex-col gap-2 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg font-bold text-foreground">
                {attemptNumber > 1
                  ? `Diagnostic Practical Reattempt #${attemptNumber}`
                  : "Initial Diagnostic Practical (F04)"}
              </h3>

              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  status === "assessed"
                    ? "bg-purple-50 text-purple-700 ring-1 ring-purple-200"
                    : status === "submitted"
                      ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                      : isReattemptDraft
                        ? "bg-amber-50 text-amber-800 ring-1 ring-amber-300"
                        : "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                }`}
              >
                {status === "assessed"
                  ? "Assessed"
                  : status === "submitted"
                    ? "Under Review"
                    : isReattemptDraft
                      ? `Reattempt Draft #${attemptNumber}`
                      : "Draft Attempt"}
              </span>
            </div>

            <p className="mt-1 text-xs text-muted-foreground">
              Demonstrated readiness practical for Days 1–28 differentiation.
              Low readiness triggers support, never automatic exclusion.
            </p>
          </div>

          {submittedAt && (
            <span className="text-xs text-muted-foreground">
              Submitted: {formatDate(submittedAt)}
            </span>
          )}
        </div>

        {/* Active Pathway Banner (if assessed) */}
        {activePathway && status === "assessed" && (
          <div className="space-y-1 rounded-xl border border-purple-200 bg-purple-50/50 p-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wider text-purple-700 uppercase">
                Assigned Pathway:
              </span>
              <span className="rounded-md bg-purple-600 px-2 py-0.5 text-xs font-bold text-white capitalize">
                {activePathway.pathway}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-purple-900">
              <strong className="font-semibold">Reason: </strong>
              {activePathway.reason}
            </p>
          </div>
        )}

        {/* Supervisor Feedback (if currently showing an assessed attempt) */}
        {status === "assessed" && initialAttempt?.feedback && (
          <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
            <h4 className="text-xs font-semibold text-emerald-900">
              Supervisor Assessment Feedback (Attempt #{attemptNumber})
            </h4>
            <p className="text-xs leading-relaxed whitespace-pre-wrap text-foreground">
              {initialAttempt.feedback}
            </p>
            {initialAttempt.reattempt_plan && (
              <div className="border-t border-emerald-100 pt-2 text-xs text-muted-foreground">
                <strong className="font-semibold text-emerald-900">
                  Reattempt & Growth Plan:{" "}
                </strong>
                <p className="mt-0.5 whitespace-pre-wrap text-emerald-800">
                  {initialAttempt.reattempt_plan}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Incomplete Evidence & Supported Reattempt Path (Feature Book F04 Rule) */}
        {isIncomplete && status === "assessed" && (
          <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <span className="inline-flex h-2 w-2 rounded-full bg-amber-500" />
              <span>Incomplete Practical Evidence Identified</span>
            </div>
            <p className="leading-relaxed text-amber-800">
              The recorded attempt was submitted with missing evidence in:{" "}
              <strong className="font-semibold text-amber-950">
                {missingEvidenceCategories.join(", ")}
              </strong>
              .
            </p>
            <div className="rounded-lg border border-amber-200/80 bg-card/80 p-3 text-amber-900">
              <strong className="font-semibold text-amber-950">
                Supported Reattempt Path:{" "}
              </strong>
              <span>
                {initialAttempt?.reattempt_plan
                  ? initialAttempt.reattempt_plan
                  : "Start a diagnostic reattempt below and provide the missing evidence sections to qualify for an accelerated readiness pathway update."}
              </span>
            </div>
          </div>
        )}

        {/* Eligible for Reattempt Action Panel */}
        {status === "assessed" && (
          <div className="rounded-2xl border border-purple-200 bg-purple-50/50 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-purple-600" />
                  <h4 className="text-sm font-bold text-purple-950">
                    Eligible for Diagnostic Reattempt
                  </h4>
                </div>
                <p className="text-xs leading-relaxed text-purple-800">
                  {initialAttempt?.reattempt_plan
                    ? `Your attempt has been assessed with a targeted reattempt plan. You may start a new diagnostic reattempt (Attempt #${attemptNumber + 1}) to address the feedback and demonstrate expanded readiness.`
                    : `Your attempt has been assessed. While a reattempt was not mandated, you may start a new diagnostic reattempt (Attempt #${attemptNumber + 1}) if you wish to provide additional evidence.`}
                </p>
              </div>

              <button
                type="button"
                disabled={reattemptLoading}
                onClick={handleStartReattempt}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 focus:outline-hidden disabled:opacity-50"
              >
                {reattemptLoading ? (
                  <>
                    <svg
                      className="h-3.5 w-3.5 animate-spin text-white"
                      viewBox="0 0 24 24"
                      fill="none"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v8H4z"
                      />
                    </svg>
                    Starting Reattempt...
                  </>
                ) : (
                  <>
                    Start Diagnostic Reattempt (Attempt #{attemptNumber + 1})
                    &rarr;
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Reattempt Draft Guidance & Reference to Previous Feedback */}
        {isReattemptDraft && previousAssessedAttempt && (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <svg
                className="h-4 w-4 text-amber-700"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <span className="font-semibold text-amber-900">
                Working on Reattempt #{attemptNumber}
              </span>
            </div>
            <p className="leading-relaxed text-amber-800">
              Incorporate the supervisor feedback and reattempt guidance from
              Attempt #{previousAssessedAttempt.attempt_number} below as you
              prepare your new evidence.
            </p>
            {previousAssessedAttempt.reattempt_plan && (
              <div className="rounded-lg border border-amber-200/80 bg-card/70 p-3 text-xs">
                <span className="font-semibold text-amber-950">
                  Targeted Reattempt Plan:
                </span>
                <p className="mt-1 whitespace-pre-wrap text-foreground">
                  {previousAssessedAttempt.reattempt_plan}
                </p>
              </div>
            )}
            {previousAssessedAttempt.feedback && (
              <div className="rounded-lg border border-amber-200/80 bg-card/70 p-3 text-xs">
                <span className="font-semibold text-amber-950">
                  Prior Feedback:
                </span>
                <p className="mt-1 whitespace-pre-wrap text-foreground">
                  {previousAssessedAttempt.feedback}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Curriculum Disclosure Notice for initial drafts */}
        {!isFrozen && !isReattemptDraft && (
          <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-800">
            <p className="font-semibold">
              Practical Challenge Target Release Note
            </p>
            <p className="leading-relaxed">
              Official starter repositories, code targets, and debugging tasks
              are published by the Curriculum Lead at orientation. You may
              record your evidence below as you complete each component.
            </p>
          </div>
        )}

        {/* Error / Success Feedback */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
          >
            {errorMessage}
          </div>
        )}

        {fieldErrors.evidence && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
            {fieldErrors.evidence}
          </div>
        )}

        {saveState === "saved" && (
          <div
            role="status"
            className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
            >
              <path
                fillRule="evenodd"
                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                clipRule="evenodd"
              />
            </svg>
            {status === "draft"
              ? "Diagnostic draft saved."
              : "Diagnostic evidence submitted."}
          </div>
        )}

        {/* Evidence Fields */}
        <div
          className="space-y-5"
          onChange={() => {
            if (saveState === "saved") setSaveState("idle");
          }}
        >
          {/* 1. Git Evidence */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="git_evidence"
                className="block text-xs font-medium text-foreground"
              >
                1. Git & Workflow Evidence (Commit History, Branching, PR URL)
              </label>
              {!isFrozen && (
                <span className="text-[11px] text-muted-foreground">
                  {gitEvidence.length} / 2,000
                </span>
              )}
            </div>
            <textarea
              id="git_evidence"
              rows={3}
              maxLength={2000}
              disabled={isFrozen || saveState === "saving"}
              value={gitEvidence}
              onChange={(e) => setGitEvidence(e.target.value)}
              placeholder="e.g. Repository link, feature branch names, clean rebase or merge commit hashes demonstrating Git proficiency..."
              className="w-full rounded-lg border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground shadow-card placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
            />
            {fieldErrors.git_evidence && (
              <p className="mt-1 text-xs text-rose-600">
                {fieldErrors.git_evidence}
              </p>
            )}
          </div>

          {/* 2. Code Evidence */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="code_evidence"
                className="block text-xs font-medium text-foreground"
              >
                2. Code Implementation Evidence (Build Target, Implementation
                Summary)
              </label>
              {!isFrozen && (
                <span className="text-[11px] text-muted-foreground">
                  {codeEvidence.length} / 5,000
                </span>
              )}
            </div>
            <textarea
              id="code_evidence"
              rows={4}
              maxLength={5000}
              disabled={isFrozen || saveState === "saving"}
              value={codeEvidence}
              onChange={(e) => setCodeEvidence(e.target.value)}
              placeholder="e.g. Code structure, architecture decisions, algorithmic logic, or test execution logs..."
              className="w-full rounded-lg border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground shadow-card placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
            />
            {fieldErrors.code_evidence && (
              <p className="mt-1 text-xs text-rose-600">
                {fieldErrors.code_evidence}
              </p>
            )}
          </div>

          {/* 3. Debugging Evidence */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="debugging_evidence"
                className="block text-xs font-medium text-foreground"
              >
                3. Debugging & Troubleshooting Evidence
              </label>
              {!isFrozen && (
                <span className="text-[11px] text-muted-foreground">
                  {debuggingEvidence.length} / 5,000
                </span>
              )}
            </div>
            <textarea
              id="debugging_evidence"
              rows={4}
              maxLength={5000}
              disabled={isFrozen || saveState === "saving"}
              value={debuggingEvidence}
              onChange={(e) => setDebuggingEvidence(e.target.value)}
              placeholder="e.g. Bug root-cause diagnosis, stack-trace analysis, test failure resolutions, or performance optimizations..."
              className="w-full rounded-lg border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground shadow-card placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
            />
            {fieldErrors.debugging_evidence && (
              <p className="mt-1 text-xs text-rose-600">
                {fieldErrors.debugging_evidence}
              </p>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        {!isFrozen ? (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-border pt-2 sm:flex-row">
            <button
              type="button"
              disabled={saveState === "saving"}
              onClick={() => handleSave(false)}
              className="inline-flex w-full items-center justify-center rounded-xl border border-border bg-card px-5 py-2.5 text-xs font-semibold text-foreground shadow-card hover:bg-muted focus:outline-hidden disabled:opacity-50 sm:w-auto"
            >
              {saveState === "saving" ? "Saving..." : "Save Draft Evidence"}
            </button>

            <button
              type="button"
              disabled={saveState === "saving"}
              onClick={() => handleSave(true)}
              className="inline-flex w-full items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#5c0fb0] focus:outline-hidden disabled:opacity-50 sm:w-auto"
            >
              {attemptNumber > 1
                ? `Submit Reattempt #${attemptNumber} for Assessment \u2192`
                : "Submit for Supervisor Assessment \u2192"}
            </button>
          </div>
        ) : status === "submitted" ? (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 text-center text-xs text-indigo-900">
            <p className="font-semibold">
              Diagnostic Attempt #{attemptNumber} is submitted and under review.
            </p>
            <p className="mt-1 text-indigo-700">
              Assessment is being conducted by assigned Curriculum and
              Assessment Leads. Reattempts can be started once your evaluation
              is complete.
            </p>
          </div>
        ) : null}
      </div>

      {/* Historical Attempts Section (if student has previous attempts) */}
      {historyAttempts.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-heading text-sm font-semibold text-foreground">
              Attempt History ({historyAttempts.length} prior{" "}
              {historyAttempts.length === 1 ? "attempt" : "attempts"})
            </h4>
            <span className="text-[11px] text-muted-foreground">
              Immutable Records
            </span>
          </div>

          <div className="space-y-3">
            {historyAttempts.map((past) => {
              const isExpanded = expandedHistoryId === past.id;
              return (
                <div
                  key={past.id}
                  className="rounded-xl border border-border bg-card p-4 shadow-card transition-all sm:p-5"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-bold text-foreground">
                        Attempt #{past.attempt_number}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          past.status === "assessed"
                            ? "bg-purple-50 text-purple-700 ring-1 ring-purple-200"
                            : past.status === "submitted"
                              ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                              : "bg-gray-100 text-muted-foreground"
                        }`}
                      >
                        {past.status === "assessed"
                          ? "Assessed"
                          : past.status === "submitted"
                            ? "Under Review"
                            : "Draft"}
                      </span>
                      {past.recommended_pathway && (
                        <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-800 capitalize">
                          {past.recommended_pathway}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      {past.submitted_at && (
                        <span>Submitted: {formatDate(past.submitted_at)}</span>
                      )}
                      {past.assessed_at && (
                        <span>
                          &bull; Assessed: {formatDate(past.assessed_at)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistoryId(isExpanded ? null : past.id)
                        }
                        className="font-medium text-purple-700 hover:text-purple-900 hover:underline"
                        aria-expanded={isExpanded}
                      >
                        {isExpanded
                          ? "Hide Details \u2191"
                          : "View Details \u2193"}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Historical Details */}
                  {isExpanded && (
                    <div className="mt-4 space-y-4 border-t border-border pt-4 text-xs">
                      {past.feedback && (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                          <span className="font-semibold text-emerald-950">
                            Assessment Feedback:
                          </span>
                          <p className="mt-1 whitespace-pre-wrap text-foreground">
                            {past.feedback}
                          </p>
                          {past.reattempt_plan && (
                            <div className="mt-2 border-t border-emerald-100 pt-2">
                              <span className="font-semibold text-emerald-950">
                                Reattempt Plan:
                              </span>
                              <p className="mt-0.5 whitespace-pre-wrap text-emerald-900">
                                {past.reattempt_plan}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-3">
                        {past.git_evidence && (
                          <div>
                            <span className="font-medium text-foreground">
                              Git Evidence:
                            </span>
                            <pre className="mt-1 max-h-32 overflow-y-auto rounded-lg bg-muted p-2.5 font-mono text-[11px] whitespace-pre-wrap text-foreground">
                              {past.git_evidence}
                            </pre>
                          </div>
                        )}
                        {past.code_evidence && (
                          <div>
                            <span className="font-medium text-foreground">
                              Code Evidence:
                            </span>
                            <pre className="mt-1 max-h-32 overflow-y-auto rounded-lg bg-muted p-2.5 font-mono text-[11px] whitespace-pre-wrap text-foreground">
                              {past.code_evidence}
                            </pre>
                          </div>
                        )}
                        {past.debugging_evidence && (
                          <div>
                            <span className="font-medium text-foreground">
                              Debugging Evidence:
                            </span>
                            <pre className="mt-1 max-h-32 overflow-y-auto rounded-lg bg-muted p-2.5 font-mono text-[11px] whitespace-pre-wrap text-foreground">
                              {past.debugging_evidence}
                            </pre>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
