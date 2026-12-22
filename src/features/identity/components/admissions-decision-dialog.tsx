"use client";

import React, { useState } from "react";
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  XCircle,
  ShieldAlert,
  GraduationCap,
  Building,
  FileText,
  History,
  Loader2,
} from "lucide-react";
import type {
  AdmissionsApplicationItem,
  AdmissionsDecisionStatus,
} from "../types/application";
import { decideApplication } from "../actions/decide-application";

interface AdmissionsDecisionDialogProps {
  application: AdmissionsApplicationItem;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currentUserId?: string | null;
  canDecide?: boolean;
}

export function AdmissionsDecisionDialog({
  application,
  isOpen,
  onClose,
  onSuccess,
  currentUserId,
  canDecide = true,
}: AdmissionsDecisionDialogProps) {
  const [selectedStatus, setSelectedStatus] =
    useState<AdmissionsDecisionStatus>(
      application.status === "submitted" ? "under_review" : "accepted",
    );
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const isSelf = currentUserId === application.applicant_id;
  const isDraft = application.status === "draft";
  const isNeedsInfo = application.status === "needs_information";
  const isTerminal =
    application.status === "accepted" ||
    application.status === "declined" ||
    application.status === "withdrawn";

  // Decision desk is actionable only for unrecused staff reviewing submitted/under_review applications
  const isActionable =
    canDecide && !isSelf && !isDraft && !isNeedsInfo && !isTerminal;

  // Decision requires reason for 'declined' and 'needs_information'
  const isReasonRequired =
    selectedStatus === "declined" || selectedStatus === "needs_information";
  const isReasonValid = !isReasonRequired || reason.trim().length > 0;

  // Acceptance blocked if academic year is ineligible
  const isAcceptanceBlocked =
    selectedStatus === "accepted" && !application.is_academic_year_eligible;

  const canExecuteDecision =
    isActionable && isReasonValid && !isAcceptanceBlocked;

  const handleInitiateDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExecuteDecision) return;

    if (selectedStatus === "accepted" || selectedStatus === "declined") {
      setShowConfirmation(true);
    } else {
      executeDecision();
    }
  };

  const executeDecision = async () => {
    setIsSubmitting(true);
    setFeedback(null);

    const res = await decideApplication({
      application_id: application.id,
      status: selectedStatus,
      reason: reason.trim() || null,
    });

    setIsSubmitting(false);

    if (res.success) {
      setFeedback({
        type: "success",
        text:
          selectedStatus === "accepted"
            ? `Application accepted! Student admitted to cohort (Membership ID: ${res.membershipId || "generated"}).`
            : `Application updated to ${selectedStatus.replace("_", " ")}.`,
      });
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1200);
    } else {
      setShowConfirmation(false);
      setFeedback({
        type: "error",
        text: res.error || "Failed to submit admission decision.",
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admissions-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="admissions-dialog-title"
                className="text-base font-bold text-foreground"
              >
                {isActionable
                  ? "Admissions Review & Decision (A02)"
                  : "Application Record (A02)"}
              </h2>
              <p className="text-xs text-muted-foreground">
                {application.cohort_code} · {application.cohort_name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Separation of Duties Warning */}
          {isSelf && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <strong className="font-semibold">
                  Separation of Duties Recusal:
                </strong>{" "}
                You are the applicant on this record. To ensure independent
                verification, applicants strictly cannot review or decide their
                own applications.
              </div>
            </div>
          )}

          {/* Draft Status & Decision D07 Banner */}
          {isDraft && (
            <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <strong className="font-semibold">
                  Application in Draft Status:
                </strong>{" "}
                This application has not yet been submitted by the applicant.
                Final submission is pending ratification of Decision D07
                (Applicant Data Collection Consent). Draft records may be
                inspected for academic eligibility, but cannot be decided.
              </div>
            </div>
          )}

          {/* Needs Information Status Banner */}
          {isNeedsInfo && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <strong className="font-semibold">
                  Awaiting Applicant Response:
                </strong>{" "}
                Additional information has been requested from the applicant
                {application.decision_reason
                  ? ` ("${application.decision_reason}")`
                  : ""}
                . The applicant must review and resubmit their application
                before further admission decisions can be recorded.
              </div>
            </div>
          )}

          {/* Terminal Decision Banner */}
          {isTerminal && (
            <div
              className={`flex items-start gap-3 rounded-xl border p-4 text-xs ${
                application.status === "accepted"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : application.status === "declined"
                    ? "border-rose-200 bg-rose-50 text-rose-900"
                    : "border-border bg-muted text-foreground"
              }`}
            >
              {application.status === "accepted" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              ) : application.status === "declined" ? (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              ) : (
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <div>
                <strong className="font-semibold capitalize">
                  Application {application.status.replace("_", " ")}:
                </strong>{" "}
                {application.status === "accepted"
                  ? "This applicant has been admitted to the cohort. An authoritative cohort membership record exists."
                  : application.status === "declined"
                    ? `This application was declined. Reason: "${application.decision_reason || "None recorded"}".`
                    : "This application was withdrawn by the applicant."}
              </div>
            </div>
          )}

          {/* Conflict / Duplicate Banner */}
          {application.has_conflict_or_duplicate &&
            application.conflict_details && (
              <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                <div>
                  <strong className="font-semibold">
                    Eligibility or Duplicate Flag:
                  </strong>{" "}
                  {application.conflict_details}
                </div>
              </div>
            )}

          {/* Applicant Summary Card */}
          <div className="rounded-xl border border-border bg-muted/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-purple-100 font-bold text-purple-700">
                  {application.applicant_avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={application.applicant_avatar_url}
                      alt={application.applicant_name}
                      className="h-11 w-11 rounded-full object-cover"
                    />
                  ) : (
                    application.applicant_name.charAt(0).toUpperCase()
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground">
                      {application.applicant_name}
                    </span>
                    {application.applicant_display_name && (
                      <span className="text-xs text-muted-foreground">
                        (@{application.applicant_display_name})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Building className="h-3 w-3" />
                    <span>
                      {application.institution_name ||
                        "Institution not specified"}
                    </span>
                    {application.institutional_verified ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        <CheckCircle2 className="h-2.5 w-2.5" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Unverified Affiliation
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Status and Intake Year Pill */}
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    application.is_academic_year_eligible
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
                  }`}
                >
                  Year {application.academic_year}{" "}
                  {application.is_academic_year_eligible
                    ? "(Eligible)"
                    : "(Ineligible)"}
                </span>

                <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-700 capitalize ring-1 ring-purple-200">
                  {application.status.replace("_", " ")}
                </span>
              </div>
            </div>

            {/* Academic details */}
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border/60 pt-3 text-xs sm:grid-cols-2">
              <div>
                <span className="text-muted-foreground">
                  Programme of Study:
                </span>{" "}
                <strong className="text-foreground">
                  {application.programme_of_study || "Not provided"}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground">
                  Institutional Email:
                </span>{" "}
                <span className="font-mono text-foreground">
                  {application.institutional_email || "None on file"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Submitted At:</span>{" "}
                <span className="text-foreground">
                  {application.submitted_at
                    ? new Date(application.submitted_at).toLocaleString()
                    : "Not submitted"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Consent Policy:</span>{" "}
                <span className="text-foreground">
                  {application.consent_given_at
                    ? `Consented on ${new Date(application.consent_given_at).toLocaleDateString()}`
                    : "Consent pending (Decision D07)"}
                </span>
              </div>
            </div>
          </div>

          {/* Statement of Purpose */}
          <div className="space-y-1.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <FileText className="h-3.5 w-3.5 text-muted-foreground" />
              Applicant Statement of Purpose
            </h3>
            <div className="rounded-xl border border-border bg-muted p-4 text-xs leading-relaxed whitespace-pre-wrap text-foreground">
              {application.statement || "No written statement provided."}
            </div>
          </div>

          {/* Decision & Status Events Timeline */}
          {application.decision_history &&
            application.decision_history.length > 0 && (
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <History className="h-3.5 w-3.5 text-muted-foreground" />
                  Decision & Audit History
                </h3>
                <div className="divide-y divide-gray-100 rounded-xl border border-border bg-card">
                  {application.decision_history.map((ev) => (
                    <div key={ev.id} className="p-3 text-xs">
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {ev.from_status ? `${ev.from_status} → ` : ""}
                          <strong className="text-purple-700 capitalize">
                            {ev.to_status.replace("_", " ")}
                          </strong>
                        </span>
                        <span>{new Date(ev.created_at).toLocaleString()}</span>
                      </div>
                      {ev.reason && (
                        <p className="mt-1 text-foreground italic">
                          &quot;{ev.reason}&quot;
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Feedback Alert */}
          {feedback && (
            <div
              className={`rounded-xl p-3 text-xs font-medium ${
                feedback.type === "success"
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Decision Form (Rendered only when actionable) */}
          {isActionable ? (
            <form
              onSubmit={handleInitiateDecision}
              className="space-y-4 border-t border-border pt-4"
            >
              <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                Admissions Decision Desk
              </h3>

              {/* Status Select Options */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => setSelectedStatus("under_review")}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center text-xs font-medium transition-all ${
                    selectedStatus === "under_review"
                      ? "border-blue-500 bg-blue-50 font-bold text-blue-700"
                      : "border-border bg-card text-foreground hover:bg-muted"
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  <span>Under Review</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedStatus("needs_information")}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center text-xs font-medium transition-all ${
                    selectedStatus === "needs_information"
                      ? "border-amber-500 bg-amber-50 font-bold text-amber-700"
                      : "border-border bg-card text-foreground hover:bg-muted"
                  }`}
                >
                  <HelpCircle className="h-4 w-4" />
                  <span>Request Info</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedStatus("accepted")}
                  disabled={!application.is_academic_year_eligible}
                  title={
                    !application.is_academic_year_eligible
                      ? "Cannot accept: Ineligible academic year"
                      : undefined
                  }
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center text-xs font-medium transition-all ${
                    !application.is_academic_year_eligible
                      ? "cursor-not-allowed border-border bg-muted text-muted-foreground"
                      : selectedStatus === "accepted"
                        ? "border-emerald-500 bg-emerald-50 font-bold text-emerald-700"
                        : "border-border bg-card text-foreground hover:bg-muted"
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Accept Student</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedStatus("declined")}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center text-xs font-medium transition-all ${
                    selectedStatus === "declined"
                      ? "border-rose-500 bg-rose-50 font-bold text-rose-700"
                      : "border-border bg-card text-foreground hover:bg-muted"
                  }`}
                >
                  <XCircle className="h-4 w-4" />
                  <span>Decline</span>
                </button>
              </div>

              {/* Ineligible Acceptance Warning */}
              {isAcceptanceBlocked && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <strong>Cannot Accept:</strong> Cohort{" "}
                  {application.cohort_code} requires intake year(s){" "}
                  {application.cohort_eligible_years.join(", ")}. This applicant
                  is in Year {application.academic_year}.
                </div>
              )}

              {/* Decision Reason Input */}
              <div className="space-y-1">
                <label
                  htmlFor="decision-reason"
                  className="block text-xs font-semibold text-foreground"
                >
                  Decision Note / Reason{" "}
                  {isReasonRequired ? (
                    <span className="text-rose-600">* (Required)</span>
                  ) : (
                    <span className="font-normal text-muted-foreground">
                      (Optional)
                    </span>
                  )}
                </label>
                <textarea
                  id="decision-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    selectedStatus === "declined"
                      ? "State the reason for declining this application (visible to applicant and logged in audit trail)..."
                      : selectedStatus === "needs_information"
                        ? "Specify what evidence or clarification the applicant must provide..."
                        : "Optional internal note or admission rationale..."
                  }
                  className="w-full rounded-xl border border-border p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-500 focus:outline-hidden"
                />
              </div>

              {/* Consequential Confirmation Step */}
              {showConfirmation ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="text-xs font-bold text-amber-900">
                    Confirm{" "}
                    {selectedStatus === "accepted" ? "Admission" : "Decline"}
                  </div>
                  <p className="mt-1 text-xs text-amber-800">
                    {selectedStatus === "accepted"
                      ? `Are you sure you want to admit ${application.applicant_name} to ${application.cohort_code}? This action will create a permanent cohort membership record.`
                      : `Are you sure you want to decline ${application.applicant_name}'s application? The reason will be recorded immutably.`}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={executeDecision}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white shadow-xs ${
                        selectedStatus === "accepted"
                          ? "bg-emerald-600 hover:bg-emerald-700"
                          : "bg-rose-600 hover:bg-rose-700"
                      }`}
                    >
                      {isSubmitting && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Confirm{" "}
                      {selectedStatus === "accepted" ? "Admission" : "Decline"}
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setShowConfirmation(false)}
                      className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
                    >
                      Back
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!canExecuteDecision || isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-muted-foreground"
                  >
                    {isSubmitting && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Submit Decision
                  </button>
                </div>
              )}
            </form>
          ) : (
            <div className="flex justify-end border-t border-border pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Close Record
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
