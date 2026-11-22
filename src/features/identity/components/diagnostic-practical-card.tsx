"use client";

import React, { useState } from "react";
import type {
  DiagnosticAttempt,
  PathwayAssignment,
  SaveDiagnosticInput,
} from "../types/onboarding";
import { saveDiagnosticAttempt } from "../actions/save-diagnostic-attempt";

interface DiagnosticPracticalCardProps {
  membershipId: string;
  initialAttempt: DiagnosticAttempt | null;
  activePathway: PathwayAssignment | null;
}

export function DiagnosticPracticalCard({
  membershipId,
  initialAttempt,
  activePathway,
}: DiagnosticPracticalCardProps) {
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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isFrozen = status === "submitted" || status === "assessed";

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

    const res = await saveDiagnosticAttempt(payload);

    if (res.success && res.data) {
      setSaveState("saved");
      setAttemptId(res.data.id);
      setAttemptNumber(res.data.attempt_number);
      setStatus(res.data.status);
      setSubmittedAt(res.data.submitted_at);
      setTimeout(() => setSaveState("idle"), 3000);
    } else {
      setSaveState("error");
      setErrorMessage(res.error || "Failed to save diagnostic attempt.");
      if (res.fieldErrors) {
        setFieldErrors(res.fieldErrors);
      }
    }
  };

  return (
    <div className="space-y-6 rounded-2xl border border-gray-200 bg-white p-6 shadow-2xs sm:p-8">
      {/* Header */}
      <div className="flex flex-col gap-2 border-b border-gray-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-lg font-bold text-gray-900">
              Initial Diagnostic Practical (F04)
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                status === "assessed"
                  ? "bg-purple-50 text-purple-700 ring-1 ring-purple-200"
                  : status === "submitted"
                    ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                    : "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
              }`}
            >
              {status === "assessed"
                ? "Assessed"
                : status === "submitted"
                  ? "Under Review"
                  : "Draft Attempt"}
            </span>
          </div>

          <p className="mt-1 text-xs text-gray-500">
            Demonstrated readiness practical for Days 1–28 differentiation. Low
            readiness triggers support, never automatic exclusion.
          </p>
        </div>

        {submittedAt && (
          <span className="text-xs text-gray-400">
            Submitted: {new Date(submittedAt).toLocaleDateString()}
          </span>
        )}
      </div>

      {/* Active Pathway Banner (if assessed) */}
      {activePathway && (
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

      {/* Supervisor Feedback (if assessed) */}
      {initialAttempt?.feedback && (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <h4 className="text-xs font-semibold text-emerald-900">
            Supervisor Assessment Feedback
          </h4>
          <p className="text-xs leading-relaxed text-gray-700">
            {initialAttempt.feedback}
          </p>
          {initialAttempt.reattempt_plan && (
            <div className="border-t border-emerald-100 pt-1 text-xs text-gray-600">
              <strong className="font-semibold text-emerald-900">
                Reattempt & Growth Plan:{" "}
              </strong>
              {initialAttempt.reattempt_plan}
            </div>
          )}
        </div>
      )}

      {/* Curriculum Disclosure Notice */}
      {!isFrozen && (
        <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-800">
          <p className="font-semibold">
            Practical Challenge Target Release Note
          </p>
          <p className="leading-relaxed">
            Official starter repositories, code targets, and debugging tasks are
            published by the Curriculum Lead at orientation. You may record your
            evidence below as you complete each component.
          </p>
        </div>
      )}

      {/* Error / Success Feedback */}
      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {errorMessage}
        </div>
      )}

      {fieldErrors.evidence && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {fieldErrors.evidence}
        </div>
      )}

      {saveState === "saved" && (
        <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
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
          Attempt {attemptNumber} updated successfully!
        </div>
      )}

      {/* Evidence Fields */}
      <div className="space-y-5">
        {/* 1. Git Evidence */}
        <div>
          <label
            htmlFor="git_evidence"
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            1. Git & Workflow Evidence (Commit History, Branching, PR URL)
          </label>
          <textarea
            id="git_evidence"
            rows={3}
            maxLength={2000}
            disabled={isFrozen}
            value={gitEvidence}
            onChange={(e) => setGitEvidence(e.target.value)}
            placeholder="e.g. Repository link, feature branch names, clean rebase or merge commit hashes demonstrating Git proficiency..."
            className="w-full rounded-lg border border-gray-200 bg-white p-3 font-mono text-xs leading-relaxed text-gray-900 shadow-2xs placeholder:text-gray-400 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-gray-50 disabled:text-gray-500"
          />
          {fieldErrors.git_evidence && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.git_evidence}
            </p>
          )}
        </div>

        {/* 2. Code Evidence */}
        <div>
          <label
            htmlFor="code_evidence"
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            2. Code Implementation Evidence (Build Target, Implementation
            Summary)
          </label>
          <textarea
            id="code_evidence"
            rows={4}
            maxLength={5000}
            disabled={isFrozen}
            value={codeEvidence}
            onChange={(e) => setCodeEvidence(e.target.value)}
            placeholder="e.g. Code structure, architecture decisions, algorithmic logic, or test execution logs..."
            className="w-full rounded-lg border border-gray-200 bg-white p-3 font-mono text-xs leading-relaxed text-gray-900 shadow-2xs placeholder:text-gray-400 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-gray-50 disabled:text-gray-500"
          />
          {fieldErrors.code_evidence && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.code_evidence}
            </p>
          )}
        </div>

        {/* 3. Debugging Evidence */}
        <div>
          <label
            htmlFor="debugging_evidence"
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            3. Debugging & Troubleshooting Evidence
          </label>
          <textarea
            id="debugging_evidence"
            rows={4}
            maxLength={5000}
            disabled={isFrozen}
            value={debuggingEvidence}
            onChange={(e) => setDebuggingEvidence(e.target.value)}
            placeholder="e.g. Bug root-cause diagnosis, stack-trace analysis, test failure resolutions, or performance optimizations..."
            className="w-full rounded-lg border border-gray-200 bg-white p-3 font-mono text-xs leading-relaxed text-gray-900 shadow-2xs placeholder:text-gray-400 focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-gray-50 disabled:text-gray-500"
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
        <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 pt-2 sm:flex-row">
          <button
            type="button"
            disabled={saveState === "saving"}
            onClick={() => handleSave(false)}
            className="inline-flex w-full items-center justify-center rounded-xl border border-gray-200 bg-white px-5 py-2.5 text-xs font-semibold text-gray-700 shadow-2xs hover:bg-gray-50 focus:outline-hidden disabled:opacity-50 sm:w-auto"
          >
            {saveState === "saving" ? "Saving..." : "Save Draft Evidence"}
          </button>

          <button
            type="button"
            disabled={saveState === "saving"}
            onClick={() => handleSave(true)}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#7C3AED] px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#6D28D9] focus:outline-hidden disabled:opacity-50 sm:w-auto"
          >
            Submit for Supervisor Assessment &rarr;
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3.5 text-center text-xs text-gray-500">
          Diagnostic Attempt {attemptNumber} is submitted and locked. Assessment
          is conducted by assigned Curriculum and Assessment Leads.
        </div>
      )}
    </div>
  );
}
