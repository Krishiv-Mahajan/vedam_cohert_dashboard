"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldAlert,
  Loader2,
  FileCode,
  GitBranch,
  Bug,
  Award,
  BookOpen,
  ArrowRight,
  ExternalLink,
} from "lucide-react";
import type {
  StaffDiagnosticItem,
  ReadinessPathway,
} from "../types/onboarding";
import { assessDiagnosticAttempt } from "../actions/assess-diagnostic-attempt";

interface DiagnosticReviewDialogProps {
  diagnostic: StaffDiagnosticItem | null;
  cohortCode: string;
  cohortName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updated: {
    attemptId: string;
    pathway: ReadinessPathway;
    feedback: string;
    reattemptPlan?: string | null;
  }) => void;
  currentUserId?: string | null;
  canAssess?: boolean;
}

export function DiagnosticReviewDialog({
  diagnostic,
  cohortCode,
  isOpen,
  onClose,
  onSuccess,
  currentUserId,
  canAssess = true,
}: DiagnosticReviewDialogProps) {
  const [selectedPathway, setSelectedPathway] = useState<ReadinessPathway>(
    diagnostic?.recommended_pathway ||
      diagnostic?.current_pathway?.pathway ||
      "foundation",
  );
  const [feedback, setFeedback] = useState(diagnostic?.feedback || "");
  const [reattemptPlan, setReattemptPlan] = useState(
    diagnostic?.reattempt_plan || "",
  );
  const [reason, setReason] = useState(
    diagnostic
      ? `Diagnostic assessment attempt #${diagnostic.attempt_number} review`
      : "",
  );
  const [activeEvidenceTab, setActiveEvidenceTab] = useState<
    "all" | "git" | "code" | "debugging"
  >("all");
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState(false);

  // Lock background/body scrolling while modal is open & restore on close
  useEffect(() => {
    if (!isOpen || !diagnostic) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, diagnostic, isSubmitting, onClose]);

  if (!isOpen || !diagnostic) return null;

  const isSelf = currentUserId === diagnostic.member.user_id;
  const isAssessed = diagnostic.status === "assessed";
  const isDraft = diagnostic.status === "draft";
  const isPending = diagnostic.status === "submitted";

  // Identify missing evidence categories for incomplete practical checks (Feature Book F04)
  const missingEvidence: string[] = [];
  if (!diagnostic.git_evidence?.trim())
    missingEvidence.push("Git & Workflow Evidence");
  if (!diagnostic.code_evidence?.trim())
    missingEvidence.push("Code Implementation Evidence");
  if (!diagnostic.debugging_evidence?.trim())
    missingEvidence.push("Debugging Analysis");
  const isIncomplete = missingEvidence.length > 0;

  const isFeedbackValid = feedback.trim().length >= 5;
  const canProceedToConfirm =
    isPending && canAssess && !isSelf && isFeedbackValid && !isSubmitting;

  const handleSubmitAssessment = async () => {
    if (!canProceedToConfirm) return;

    setIsSubmitting(true);
    setActionError(null);

    const res = await assessDiagnosticAttempt({
      attempt_id: diagnostic.id,
      membership_id: diagnostic.membership_id,
      cohort_id: diagnostic.member.cohort_id,
      pathway: selectedPathway,
      feedback: feedback.trim(),
      reattempt_plan: reattemptPlan.trim() || null,
      reason: reason.trim() || undefined,
    });

    setIsSubmitting(false);

    if (res.success && res.data) {
      setActionSuccess(true);
      onSuccess({
        attemptId: diagnostic.id,
        pathway: selectedPathway,
        feedback: feedback.trim(),
        reattemptPlan: reattemptPlan.trim() || null,
      });
      setTimeout(() => {
        onClose();
      }, 1200);
    } else {
      setActionError(
        res.error ||
          "Failed to record diagnostic assessment. Please verify details and try again.",
      );
      setIsConfirming(false);
    }
  };

  const studentName =
    diagnostic.member.profile?.display_name ||
    diagnostic.member.profile?.primary_email.split("@")[0] ||
    "Student";
  const studentEmail = diagnostic.member.profile?.primary_email || "No email";
  const githubUser = diagnostic.member.profile?.github_username;

  const formattedSubmissionDate = diagnostic.submitted_at
    ? new Date(diagnostic.submitted_at).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Not submitted";

  const formattedAssessedDate = diagnostic.assessed_at
    ? new Date(diagnostic.assessed_at).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagnostic-review-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs sm:p-4"
    >
      <div className="relative flex max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        {/* Sticky Pinned Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-sm font-bold text-purple-700">
              {studentName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="diagnostic-review-title"
                  className="truncate text-base font-bold text-foreground"
                >
                  {studentName}
                </h2>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                  Attempt #{diagnostic.attempt_number}
                </span>
                {isPending && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    <Clock className="h-3 w-3" />
                    Pending Review
                  </span>
                )}
                {isAssessed && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3 w-3" />
                    Assessed
                  </span>
                )}
                {isDraft && (
                  <span className="rounded-full border border-border bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    Draft
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {studentEmail} {githubUser ? `· @${githubUser}` : ""} · Cohort{" "}
                {cohortCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground disabled:opacity-50"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Modal Content */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-6 py-5">
          {/* Action Success Alert */}
          {actionSuccess && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>
                Diagnostic assessed successfully! Readiness pathway assigned in
                immutable ledger.
              </span>
            </div>
          )}

          {/* Action Error Alert */}
          {actionError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-semibold">Assessment Error</p>
                <p className="mt-0.5 leading-relaxed">{actionError}</p>
              </div>
            </div>
          )}

          {/* SECTION 1: Diagnostic Practical Evidence */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                Diagnostic Practical Evidence
              </h3>
              <span className="text-[11px] text-muted-foreground">
                Submitted: {formattedSubmissionDate}
              </span>
            </div>

            {/* Incomplete Practical Submission Alert (Feature Book F04 Rule) */}
            {isIncomplete && (
              <div className="mb-4 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    <strong>Incomplete Practical Evidence:</strong> Missing{" "}
                    <span className="font-semibold text-amber-950">
                      {missingEvidence.join(", ")}
                    </span>
                    .
                  </span>
                </div>
                {!isAssessed && (
                  <button
                    type="button"
                    onClick={() => {
                      const note = `Address missing evidence (${missingEvidence.join(", ")}) in reattempt.`;
                      setReattemptPlan((prev) =>
                        prev ? `${prev}\n${note}` : note,
                      );
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-200"
                  >
                    Include in Reattempt Plan
                  </button>
                )}
              </div>
            )}

            {/* Evidence Segmented Filter */}
            <div className="mb-4 flex flex-wrap gap-1 rounded-xl bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => setActiveEvidenceTab("all")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeEvidenceTab === "all"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All Evidence
              </button>
              <button
                type="button"
                onClick={() => setActiveEvidenceTab("git")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeEvidenceTab === "git"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <GitBranch className="h-3.5 w-3.5 text-purple-600" />
                Git &amp; Workflow
              </button>
              <button
                type="button"
                onClick={() => setActiveEvidenceTab("code")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeEvidenceTab === "code"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileCode className="h-3.5 w-3.5 text-blue-600" />
                Code Implementation
              </button>
              <button
                type="button"
                onClick={() => setActiveEvidenceTab("debugging")}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeEvidenceTab === "debugging"
                    ? "bg-card text-foreground shadow-card"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Bug className="h-3.5 w-3.5 text-amber-600" />
                Debugging Analysis
              </button>
            </div>

            {/* Evidence Cards */}
            <div className="space-y-4">
              {/* 1. Git Evidence */}
              {(activeEvidenceTab === "all" || activeEvidenceTab === "git") && (
                <div className="rounded-xl border border-border bg-muted/50 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <GitBranch className="h-4 w-4 shrink-0 text-purple-600" />
                    <h4 className="text-xs font-bold text-foreground">
                      1. Git &amp; Workflow Evidence
                    </h4>
                  </div>
                  {diagnostic.git_evidence ? (
                    <div className="space-y-2">
                      <p className="rounded-lg border border-border bg-card p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground">
                        {diagnostic.git_evidence}
                      </p>
                      {diagnostic.git_evidence.startsWith("http") && (
                        <a
                          href={diagnostic.git_evidence}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:text-purple-900"
                        >
                          Open Git Evidence URL
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">
                      No Git evidence recorded for this attempt.
                    </p>
                  )}
                </div>
              )}

              {/* 2. Code Evidence */}
              {(activeEvidenceTab === "all" ||
                activeEvidenceTab === "code") && (
                <div className="rounded-xl border border-border bg-muted/50 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <FileCode className="h-4 w-4 shrink-0 text-blue-600" />
                    <h4 className="text-xs font-bold text-foreground">
                      2. Code Implementation Evidence
                    </h4>
                  </div>
                  {diagnostic.code_evidence ? (
                    <pre className="overflow-x-auto rounded-xl border border-gray-800 bg-gray-950 p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-gray-100">
                      {diagnostic.code_evidence}
                    </pre>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">
                      No code implementation evidence recorded.
                    </p>
                  )}
                </div>
              )}

              {/* 3. Debugging Evidence */}
              {(activeEvidenceTab === "all" ||
                activeEvidenceTab === "debugging") && (
                <div className="rounded-xl border border-border bg-muted/50 p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <Bug className="h-4 w-4 shrink-0 text-amber-600" />
                    <h4 className="text-xs font-bold text-foreground">
                      3. Practical Debugging Analysis
                    </h4>
                  </div>
                  {diagnostic.debugging_evidence ? (
                    <p className="rounded-lg border border-border bg-card p-3 text-xs leading-relaxed break-words whitespace-pre-wrap text-foreground">
                      {diagnostic.debugging_evidence}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">
                      No debugging analysis recorded.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* SECTION 2: Assessment Details / Assessment Action */}
          <div className="border-t border-border pt-5">
            {/* Case A: Already Assessed View */}
            {isAssessed && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                    Recorded Assessment
                  </h3>
                  {formattedAssessedDate && (
                    <span className="text-[11px] text-muted-foreground">
                      Assessed: {formattedAssessedDate}
                    </span>
                  )}
                </div>

                <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award className="h-5 w-5 text-emerald-700" />
                      <span className="text-xs font-bold text-foreground">
                        Assigned Pathway:
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide uppercase ${
                        diagnostic.recommended_pathway === "accelerated"
                          ? "border border-purple-200 bg-purple-100 text-purple-900"
                          : "border border-blue-200 bg-blue-100 text-blue-900"
                      }`}
                    >
                      {diagnostic.recommended_pathway || "Unspecified"}
                    </span>
                  </div>

                  {diagnostic.feedback && (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-foreground">
                        Curriculum Feedback:
                      </p>
                      <p className="rounded-xl border border-emerald-100 bg-card p-3 text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                        {diagnostic.feedback}
                      </p>
                    </div>
                  )}

                  {diagnostic.reattempt_plan && (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-foreground">
                        Reattempt &amp; Growth Plan:
                      </p>
                      <p className="rounded-xl border border-emerald-100 bg-card p-3 text-xs leading-relaxed whitespace-pre-wrap text-foreground">
                        {diagnostic.reattempt_plan}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 rounded-xl border border-border bg-muted p-3 text-[11px] text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Terminal Decision: Pathway assignment is active in the
                    immutable cohort ledger.
                  </span>
                </div>
              </div>
            )}

            {/* Case B: Separation of Duties (Learner Self-Assessment Guard) */}
            {isPending && isSelf && (
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="space-y-1">
                  <p className="font-bold">
                    Separation of Duties Notice (PRD Invariant)
                  </p>
                  <p className="leading-relaxed text-amber-800">
                    You authored this diagnostic submission. Programme integrity
                    rules strictly prohibit learners from assessing their own
                    diagnostic practicals or self-assigning readiness pathways,
                    even if you hold Curriculum Lead permissions. Another
                    authorized staff member must perform this assessment.
                  </p>
                </div>
              </div>
            )}

            {/* Case C: Unauthorized Staff */}
            {isPending && !canAssess && !isSelf && (
              <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted p-4 text-xs text-foreground">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="space-y-1">
                  <p className="font-bold">Read-Only Diagnostic View</p>
                  <p className="leading-relaxed text-muted-foreground">
                    You do not hold Curriculum Lead or Governance role grants
                    for Cohort {cohortCode}. Only designated curriculum
                    supervisors can assess diagnostics and assign readiness
                    pathways.
                  </p>
                </div>
              </div>
            )}

            {/* Case D: Draft Attempt */}
            {isDraft && (
              <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted p-4 text-xs text-muted-foreground">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                <p className="leading-relaxed">
                  This attempt is in <strong>Draft</strong> status. The learner
                  has not finalized and submitted their diagnostic evidence yet.
                  Only submitted attempts can be assessed.
                </p>
              </div>
            )}

            {/* Case E: Active Assessment Workflow (Submitted & Authorized & Not Self) */}
            {isPending && canAssess && !isSelf && !actionSuccess && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold tracking-wider text-purple-900 uppercase">
                    Staff Diagnostic Assessment (W13)
                  </h3>
                  <span className="rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                    Cohort {cohortCode}
                  </span>
                </div>

                {!isConfirming ? (
                  /* Form View */
                  <div className="space-y-5">
                    {/* 1. Pathway Selection */}
                    <div>
                      <label className="mb-2 block text-xs font-bold text-foreground">
                        1. Recommended Readiness Pathway{" "}
                        <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {/* Foundation Card */}
                        <label
                          className={`relative flex cursor-pointer flex-col rounded-xl border-2 p-4 transition-all ${
                            selectedPathway === "foundation"
                              ? "border-purple-600 bg-purple-50/50 shadow-xs"
                              : "border-border bg-card hover:border-border"
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                              <BookOpen className="h-4 w-4 text-purple-600" />
                              Foundation Pathway
                            </span>
                            <input
                              type="radio"
                              name="pathway"
                              value="foundation"
                              checked={selectedPathway === "foundation"}
                              onChange={() => setSelectedPathway("foundation")}
                              className="h-4 w-4 text-purple-600 focus:ring-purple-500"
                            />
                          </div>
                          <p className="text-[11px] leading-relaxed text-muted-foreground">
                            Structured reinforcement of programming syntax, Git
                            branching fundamentals, and dedicated pod mentor
                            support.
                          </p>
                        </label>

                        {/* Accelerated Card */}
                        <label
                          className={`relative flex cursor-pointer flex-col rounded-xl border-2 p-4 transition-all ${
                            selectedPathway === "accelerated"
                              ? "border-purple-600 bg-purple-50/50 shadow-xs"
                              : "border-border bg-card hover:border-border"
                          }`}
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                              <Award className="h-4 w-4 text-emerald-600" />
                              Accelerated Pathway
                            </span>
                            <input
                              type="radio"
                              name="pathway"
                              value="accelerated"
                              checked={selectedPathway === "accelerated"}
                              onChange={() => setSelectedPathway("accelerated")}
                              className="h-4 w-4 text-purple-600 focus:ring-purple-500"
                            />
                          </div>
                          <p className="text-[11px] leading-relaxed text-muted-foreground">
                            Immediate progression to advanced track missions,
                            autonomous problem solving, and fast-track sprint
                            velocity.
                          </p>
                        </label>
                      </div>
                    </div>

                    {/* 2. Feedback (Required) */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label
                          htmlFor="assessment_feedback"
                          className="text-xs font-bold text-foreground"
                        >
                          2. Assessment Feedback{" "}
                          <span className="text-rose-600">*</span>
                        </label>
                        <span
                          className={`text-[10px] ${
                            feedback.trim().length < 5
                              ? "font-semibold text-rose-600"
                              : "text-muted-foreground"
                          }`}
                        >
                          {feedback.trim().length} / 5,000 chars (min. 5)
                        </span>
                      </div>
                      <textarea
                        id="assessment_feedback"
                        rows={3}
                        maxLength={5000}
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        placeholder="Provide clear, constructive feedback on Git workflows, algorithmic implementation, and debugging proficiency..."
                        className="w-full rounded-xl border border-border bg-card p-3 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600 focus:outline-hidden"
                      />
                    </div>

                    {/* 3. Reattempt Plan (Optional) */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label
                          htmlFor="reattempt_plan"
                          className="text-xs font-medium text-foreground"
                        >
                          3. Reattempt &amp; Growth Plan{" "}
                          <span className="text-muted-foreground">
                            (Optional)
                          </span>
                        </label>
                        <span className="text-[10px] text-muted-foreground">
                          {reattemptPlan.trim().length} / 5,000 chars
                        </span>
                      </div>
                      <textarea
                        id="reattempt_plan"
                        rows={2}
                        maxLength={5000}
                        value={reattemptPlan}
                        onChange={(e) => setReattemptPlan(e.target.value)}
                        placeholder="Optional. If student requires structured practice or a second diagnostic attempt before sprint start..."
                        className="w-full rounded-xl border border-border bg-card p-3 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600 focus:outline-hidden"
                      />
                    </div>

                    {/* 4. Assignment Reason (Optional) */}
                    <div>
                      <label
                        htmlFor="assignment_reason"
                        className="mb-1 block text-xs font-medium text-foreground"
                      >
                        4. Audit Trail Reason{" "}
                        <span className="text-muted-foreground">
                          (Optional)
                        </span>
                      </label>
                      <input
                        type="text"
                        id="assignment_reason"
                        maxLength={2000}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="e.g. Diagnostic assessment review: foundation pathway assigned"
                        className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600 focus:outline-hidden"
                      />
                    </div>
                  </div>
                ) : (
                  /* Confirmation Preview View */
                  <div className="space-y-4 rounded-2xl border border-purple-200 bg-purple-50/50 p-5">
                    <div className="flex items-center gap-2 text-purple-900">
                      <Award className="h-5 w-5 text-purple-700" />
                      <h4 className="text-sm font-bold">
                        Confirm Diagnostic Assessment
                      </h4>
                    </div>

                    <div className="space-y-3 rounded-xl border border-purple-100 bg-card p-4 text-xs">
                      <div className="flex items-center justify-between border-b border-border pb-2">
                        <span className="text-muted-foreground">Student:</span>
                        <span className="font-bold text-foreground">
                          {studentName} ({studentEmail})
                        </span>
                      </div>

                      <div className="flex items-center justify-between border-b border-border pb-2">
                        <span className="text-muted-foreground">
                          Selected Pathway:
                        </span>
                        <span
                          className={`font-bold tracking-wider uppercase ${
                            selectedPathway === "accelerated"
                              ? "text-purple-700"
                              : "text-blue-700"
                          }`}
                        >
                          {selectedPathway} Pathway
                        </span>
                      </div>

                      <div className="space-y-1 border-b border-border pb-2">
                        <span className="text-muted-foreground">Feedback:</span>
                        <p className="leading-relaxed font-medium text-foreground italic">
                          &ldquo;{feedback.trim()}&rdquo;
                        </p>
                      </div>

                      {reattemptPlan.trim() && (
                        <div className="space-y-1">
                          <span className="text-muted-foreground">
                            Reattempt Plan:
                          </span>
                          <p className="leading-relaxed font-medium text-foreground">
                            {reattemptPlan.trim()}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <p className="leading-relaxed">
                        <strong>Atomic Transaction:</strong> Confirming will
                        atomically transition this attempt to{" "}
                        <strong>assessed</strong>, assign the readiness pathway
                        in the database ledger, and log audit entries. This
                        action cannot be undone.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Pinned Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-border bg-muted/80 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            {isAssessed || actionSuccess ? "Close" : "Cancel"}
          </button>

          {isPending && canAssess && !isSelf && !actionSuccess && (
            <div className="flex items-center gap-2">
              {!isConfirming ? (
                <button
                  type="button"
                  onClick={() => setIsConfirming(true)}
                  disabled={!canProceedToConfirm}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-purple-800 disabled:opacity-50"
                >
                  Proceed to Confirmation
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setIsConfirming(false)}
                    disabled={isSubmitting}
                    className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    Back to Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitAssessment}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-purple-800 disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Recording Assessment...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm &amp; Record Assessment
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
