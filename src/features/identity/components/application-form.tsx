"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import type {
  ApplicationDraft,
  CohortOption,
  SaveDraftInput,
} from "../types/application";
import { saveApplicationDraft } from "../actions/save-application-draft";
import { submitApplication } from "../actions/submit-application";
import type { Database } from "@/types/database";

interface ApplicationFormProps {
  initialApplication: ApplicationDraft | null;
  cohorts: CohortOption[];
  applicantEmail?: string;
  submissionConsent:
    | Database["public"]["Functions"]["get_application_submission_consent"]["Returns"][number]
    | null;
}

export function ApplicationForm({
  initialApplication,
  cohorts,
  applicantEmail,
  submissionConsent,
}: ApplicationFormProps) {
  // Default to initial application cohort or first published cohort
  const defaultCohortId = initialApplication?.cohort_id || cohorts[0]?.id || "";

  const [cohortId, setCohortId] = useState(defaultCohortId);
  const [academicYear, setAcademicYear] = useState<number>(
    cohorts[0]?.eligible_academic_years[0] ??
      initialApplication?.academic_year ??
      1,
  );
  const [institutionName, setInstitutionName] = useState(
    initialApplication?.institution_name || "",
  );
  const [programmeOfStudy, setProgrammeOfStudy] = useState(
    initialApplication?.programme_of_study || "",
  );
  const [statement, setStatement] = useState(
    initialApplication?.statement || "",
  );

  // Application ID for optimistic concurrency
  const [applicationId, setApplicationId] = useState<string | null>(
    initialApplication?.id || null,
  );

  // Read-only state can be dynamically updated if server reports application was locked
  const [isLockedByServer, setIsLockedByServer] = useState(false);

  // When switching cohorts before saving, ensure academic year aligns with new cohort intake rules
  const handleCohortChange = (newCohortId: string) => {
    setCohortId(newCohortId);
    const targetCohort = cohorts.find((c) => c.id === newCohortId);
    if (
      targetCohort?.eligible_academic_years &&
      targetCohort.eligible_academic_years.length > 0 &&
      !targetCohort.eligible_academic_years.includes(academicYear)
    ) {
      setAcademicYear(targetCohort.eligible_academic_years[0]);
    }
  };

  // Save state
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    initialApplication?.updated_at || null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [acceptedConsentId, setAcceptedConsentId] = useState<string | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const consentAccepted =
    submissionConsent !== null &&
    acceptedConsentId === submissionConsent.policy_version_id;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isReadOnly =
    isLockedByServer ||
    (initialApplication?.status !== undefined &&
      initialApplication?.status !== null &&
      initialApplication?.status !== "draft" &&
      initialApplication?.status !== "needs_information");

  // Selected cohort configuration
  const selectedCohort = cohorts.find((c) => c.id === cohortId);
  const eligibleYears = selectedCohort?.eligible_academic_years || [1, 2];
  const isYearEligible = eligibleYears.includes(academicYear);

  // Debounced autosave ref
  const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isInitialMount = useRef(true);

  // Request counter to protect against stale out-of-order autosave responses
  const latestRequestIdRef = useRef<number>(0);

  // Track latest dirty state
  const latestStateRef = useRef({
    cohortId,
    academicYear,
    institutionName,
    programmeOfStudy,
    statement,
    applicationId,
    isReadOnly,
  });

  useEffect(() => {
    latestStateRef.current = {
      cohortId,
      academicYear,
      institutionName,
      programmeOfStudy,
      statement,
      applicationId,
      isReadOnly,
    };
  }, [
    cohortId,
    academicYear,
    institutionName,
    programmeOfStudy,
    statement,
    applicationId,
    isReadOnly,
  ]);

  // Unsaved changes beforeunload warning
  const hasUnsavedChanges = useRef(false);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  // Core save function
  const executeSave = useCallback(async () => {
    const current = latestStateRef.current;
    if (current.isReadOnly || !current.cohortId) return;

    const requestId = ++latestRequestIdRef.current;
    setSaveStatus("saving");
    setErrorMessage(null);

    const savedSnapshot = {
      cohortId: current.cohortId,
      academicYear: current.academicYear,
      institutionName: current.institutionName,
      programmeOfStudy: current.programmeOfStudy,
      statement: current.statement,
    };

    const payload: SaveDraftInput = {
      id: current.applicationId,
      cohort_id: current.cohortId,
      academic_year: current.academicYear,
      institution_name: current.institutionName.trim() || null,
      programme_of_study: current.programmeOfStudy.trim() || null,
      statement: current.statement.trim() || null,
    };

    const result = await saveApplicationDraft(payload);

    // If a newer request was dispatched while this save was in flight, ignore this response
    if (requestId !== latestRequestIdRef.current) {
      return;
    }

    if (result.success && result.data) {
      setApplicationId(result.data.id);
      setLastSavedAt(result.data.updated_at);
      setFieldErrors({});

      // Preserve unsaved changes flag if newer edits occurred while request was in-flight
      const isStillDirty =
        latestStateRef.current.cohortId !== savedSnapshot.cohortId ||
        latestStateRef.current.academicYear !== savedSnapshot.academicYear ||
        latestStateRef.current.institutionName !==
          savedSnapshot.institutionName ||
        latestStateRef.current.programmeOfStudy !==
          savedSnapshot.programmeOfStudy ||
        latestStateRef.current.statement !== savedSnapshot.statement;

      if (isStillDirty) {
        hasUnsavedChanges.current = true;
        setSaveStatus("idle");
      } else {
        hasUnsavedChanges.current = false;
        setSaveStatus("saved");
      }
    } else {
      if (result.isLocked) {
        setIsLockedByServer(true);
        hasUnsavedChanges.current = false;
      }
      setSaveStatus("error");
      setErrorMessage(result.error || "Failed to save draft.");
      if (result.fieldErrors) {
        setFieldErrors(result.fieldErrors);
      }
    }
  }, []);

  // Trigger autosave when fields change (after 1200ms debounce)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    if (isReadOnly) return;

    hasUnsavedChanges.current = true;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = setTimeout(() => {
      executeSave();
    }, 1200);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [
    cohortId,
    academicYear,
    institutionName,
    programmeOfStudy,
    statement,
    executeSave,
    isReadOnly,
  ]);

  async function handleSubmission() {
    if (
      !submissionConsent ||
      !consentAccepted ||
      !applicationId ||
      !lastSavedAt
    )
      return;
    if (hasUnsavedChanges.current || saveStatus === "saving") {
      setSubmissionError("Save your latest changes before submitting.");
      return;
    }

    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const result = await submitApplication({
        applicationId,
        policyVersionId: submissionConsent.policy_version_id,
        expectedUpdatedAt: lastSavedAt,
        consentAccepted,
      });
      if (result.error) {
        setSubmissionError(result.error);
        return;
      }
      setIsLockedByServer(true);
    } catch {
      setSubmissionError("We couldn’t submit your application. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (isSubmitting) return;
        if (autosaveTimerRef.current) {
          clearTimeout(autosaveTimerRef.current);
          autosaveTimerRef.current = null;
        }
        executeSave();
      }}
      className="space-y-8"
    >
      {/* Top Save Status Indicator */}
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div className="text-sm">
          {applicantEmail && (
            <span className="text-muted-foreground">
              Applying as:{" "}
              <strong className="font-medium text-foreground">
                {applicantEmail}
              </strong>
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {saveStatus === "saving" && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-amber-600">
              <svg
                className="h-3.5 w-3.5 animate-spin text-amber-500"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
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
              Saving draft...
            </span>
          )}
          {saveStatus === "saved" && (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-600">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="h-3.5 w-3.5"
              >
                <path
                  fillRule="evenodd"
                  d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                  clipRule="evenodd"
                />
              </svg>
              Autosaved
            </span>
          )}
          {saveStatus === "error" && (
            <span className="text-xs font-medium text-rose-600">
              Save failed. Check errors below.
            </span>
          )}

          {!isReadOnly && (
            <button
              type="submit"
              disabled={saveStatus === "saving" || isSubmitting}
              className="inline-flex items-center justify-center rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-card transition-colors hover:bg-muted focus:outline-hidden disabled:opacity-50"
            >
              Save Now
            </button>
          )}
        </div>
      </div>

      {/* Global Error Banner */}
      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
          <strong className="font-semibold">Error: </strong>
          {errorMessage}
        </div>
      )}

      {/* Section 1: Cohort Selection */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            1. Cohort Enrolment
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Select the cohort you are applying to join.
          </p>
        </div>

        {cohorts.length === 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
            No active cohorts are currently open for admission.
          </div>
        ) : (
          <div>
            <label
              htmlFor="cohort_id"
              className="mb-1 block text-xs font-medium text-foreground"
            >
              Cohort
            </label>
            <select
              id="cohort_id"
              value={cohortId}
              disabled={isReadOnly || isSubmitting || !!applicationId}
              onChange={(e) => handleCohortChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground shadow-card transition-colors focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
            >
              {cohorts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code}) — {c.planned_days} days /{" "}
                  {c.planned_sessions} sessions
                </option>
              ))}
            </select>
            {fieldErrors.cohort_id && (
              <p className="mt-1 text-xs text-rose-600">
                {fieldErrors.cohort_id}
              </p>
            )}
          </div>
        )}

        {selectedCohort?.summary && (
          <p className="rounded-lg border border-border bg-muted p-3 text-xs text-muted-foreground">
            {selectedCohort.summary}
          </p>
        )}
      </div>

      {/* Section 2: Academic Details */}
      <div className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            2. Academic Details
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Provide your current college academic year and institutional
            affiliation.
          </p>
        </div>

        {/* Academic Year Selection */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-foreground">
            Current Academic Year
          </label>
          <div className="grid grid-cols-5 gap-2 sm:gap-3">
            {[1, 2, 3, 4, 5].map((year) => {
              const eligible = eligibleYears.includes(year);
              const isSelected = academicYear === year;

              return (
                <button
                  key={year}
                  type="button"
                  disabled={isReadOnly || isSubmitting}
                  onClick={() => setAcademicYear(year)}
                  className={`flex flex-col items-center justify-center rounded-xl border p-3 text-center transition-all ${
                    isSelected
                      ? "border-purple-600 bg-purple-50/70 text-purple-900 ring-2 ring-purple-600"
                      : "border-border bg-card text-foreground hover:border-border hover:bg-muted"
                  } ${!eligible ? "opacity-60" : ""} disabled:opacity-50`}
                >
                  <span className="text-sm font-bold">Year {year}</span>
                  <span
                    className={`mt-0.5 text-[10px] font-medium ${
                      eligible ? "text-emerald-600" : "text-amber-600"
                    }`}
                  >
                    {eligible ? "Eligible" : "Ineligible"}
                  </span>
                </button>
              );
            })}
          </div>

          {!isYearEligible && (
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-700">
              Note: {selectedCohort?.name || "This cohort"} only admits students
              in <strong>Year {eligibleYears.join(" and Year ")}</strong>.
              Please select an eligible academic year to save your application.
            </p>
          )}

          {fieldErrors.academic_year && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.academic_year}
            </p>
          )}
        </div>

        {/* Institution Name */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="institution_name"
              className="block text-xs font-medium text-foreground"
            >
              Institution / College Name
            </label>
            <span className="text-[11px] text-muted-foreground">
              {institutionName.length}/300
            </span>
          </div>
          <input
            id="institution_name"
            type="text"
            maxLength={300}
            disabled={isReadOnly || isSubmitting}
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="e.g. Indian Institute of Technology or National Engineering College"
            className="w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground shadow-card transition-colors placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
          />
          {fieldErrors.institution_name && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.institution_name}
            </p>
          )}
        </div>

        {/* Programme of Study */}
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label
              htmlFor="programme_of_study"
              className="block text-xs font-medium text-foreground"
            >
              Programme of Study / Major
            </label>
            <span className="text-[11px] text-muted-foreground">
              {programmeOfStudy.length}/300
            </span>
          </div>
          <input
            id="programme_of_study"
            type="text"
            maxLength={300}
            disabled={isReadOnly || isSubmitting}
            value={programmeOfStudy}
            onChange={(e) => setProgrammeOfStudy(e.target.value)}
            placeholder="e.g. B.Tech Computer Science & Engineering"
            className="w-full rounded-lg border border-border bg-card px-3.5 py-2 text-sm text-foreground shadow-card transition-colors placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
          />
          {fieldErrors.programme_of_study && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.programme_of_study}
            </p>
          )}
        </div>
      </div>

      {/* Section 3: Statement of Purpose */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-foreground">
              3. Statement of Purpose
            </h3>
            <span className="text-xs text-muted-foreground">
              {statement.length}/10,000 characters
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tell us about your coding journey, previous projects, and what you
            aim to build during the cohort.
          </p>
        </div>

        <div>
          <textarea
            id="statement"
            rows={8}
            maxLength={10000}
            disabled={isReadOnly || isSubmitting}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="Share details about:&#10;1. What technologies or tools you have worked with&#10;2. Open-source or coursework projects you are proud of&#10;3. Why you wish to dedicate 180 days to the Vedam cohort..."
            className="w-full rounded-lg border border-border bg-card p-3.5 font-sans text-sm leading-relaxed text-foreground shadow-card transition-colors placeholder:text-muted-foreground focus:border-purple-500 focus:ring-1 focus:ring-purple-500 focus:outline-hidden disabled:bg-muted disabled:text-muted-foreground"
          />
          {fieldErrors.statement && (
            <p className="mt-1 text-xs text-rose-600">
              {fieldErrors.statement}
            </p>
          )}
        </div>
      </div>

      {/* Section 4: Submission & Policy Notice */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            4. Review & Submission
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Your draft is automatically saved as you type.
          </p>
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-muted p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Draft Status:</span>
            <span className="font-semibold text-foreground">
              {saveStatus === "saved"
                ? "All changes saved"
                : saveStatus === "saving"
                  ? "Saving..."
                  : "Draft ready"}
            </span>
          </div>
          {lastSavedAt && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Last saved at:</span>
              <span>{new Date(lastSavedAt).toLocaleString()}</span>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col items-center justify-between gap-3 pt-2 sm:flex-row">
          {!isReadOnly && (
            <button
              type="submit"
              disabled={saveStatus === "saving" || isSubmitting}
              className="inline-flex w-full items-center justify-center rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground shadow-card transition-colors hover:bg-muted focus:outline-hidden disabled:opacity-50 sm:w-auto"
            >
              {saveStatus === "saving" ? "Saving..." : "Save Draft"}
            </button>
          )}

          {!isReadOnly &&
            (submissionConsent ? (
              <div className="space-y-3">
                <p className="text-sm text-foreground">
                  {submissionConsent.public_summary}
                </p>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(event) =>
                      setAcceptedConsentId(
                        event.target.checked
                          ? submissionConsent.policy_version_id
                          : null,
                      )
                    }
                  />
                  I agree to the terms of consent policy version{" "}
                  {submissionConsent.version_number}.
                </label>
                {submissionError && (
                  <p role="alert" className="text-sm text-destructive">
                    {submissionError}
                  </p>
                )}
                <button
                  type="button"
                  disabled={
                    !consentAccepted ||
                    !applicationId ||
                    saveStatus === "saving" ||
                    isSubmitting
                  }
                  onClick={handleSubmission}
                  className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {isSubmitting ? "Submitting…" : "Submit application"}
                </button>
                {!applicationId && (
                  <p className="text-xs text-muted-foreground">
                    Save your draft to submit it.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Application submission is currently closed. You can still save
                your draft.
              </p>
            ))}
        </div>
      </div>
    </form>
  );
}
