"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, AlertCircle, Loader2, X } from "lucide-react";
import { createCohort } from "../actions/create-cohort";
import type { CreateCohortInput } from "../types/cohorts";

interface CreateCohortDialogProps {
  canCreate: boolean;
}

export function CreateCohortDialog({ canCreate }: CreateCohortDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [intakeNumber, setIntakeNumber] = useState<number>(2);
  const [academicYears, setAcademicYears] = useState<number[]>([1]);
  const [plannedDays, setPlannedDays] = useState<number>(180);
  const [plannedSessions, setPlannedSessions] = useState<number>(26);
  const [summary, setSummary] = useState("");

  const handleIntakeChange = (val: number) => {
    setIntakeNumber(val);
    if (val > 1) {
      // Per database constraints, later intakes admit first-years only
      setAcademicYears([1]);
    }
  };

  const toggleAcademicYear = (yr: number) => {
    if (intakeNumber > 1) return; // Locked to Year 1 only for intake > 1
    if (academicYears.includes(yr)) {
      if (academicYears.length > 1) {
        setAcademicYears(academicYears.filter((y) => y !== yr));
      }
    } else {
      setAcademicYears([...academicYears, yr].sort());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});

    const payload: CreateCohortInput = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      intakeNumber,
      eligibleAcademicYears: academicYears,
      plannedDays,
      plannedSessions,
      summary: summary.trim() || null,
    };

    const res = await createCohort(payload);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error ?? "Failed to create cohort.");
      if (res.fieldErrors) {
        setFieldErrors(res.fieldErrors);
      }
      return;
    }

    setIsOpen(false);
    if (res.data?.cohortId) {
      router.push(`/settings/cohorts/${res.data.cohortId}`);
    } else {
      router.refresh();
    }
  };

  if (!canCreate) {
    return null;
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-purple-800"
      >
        <Plus className="h-4 w-4" />
        <span>Create Cohort</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            className="w-full max-w-lg rounded-2xl bg-card p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Create New Cohort
                </h3>
                <p className="text-xs text-muted-foreground">
                  Initializes a draft cohort with 4 track offerings and intake
                  eligibility.
                </p>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {/* Code */}
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Cohort Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. C02"
                    required
                    className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                  />
                  {fieldErrors.code && (
                    <p className="mt-1 text-[11px] text-rose-600">
                      {fieldErrors.code}
                    </p>
                  )}
                </div>

                {/* Intake Number */}
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Intake Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={intakeNumber}
                    onChange={(e) =>
                      handleIntakeChange(parseInt(e.target.value, 10) || 1)
                    }
                    required
                    className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                  />
                  {fieldErrors.intakeNumber && (
                    <p className="mt-1 text-[11px] text-rose-600">
                      {fieldErrors.intakeNumber}
                    </p>
                  )}
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Cohort Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Vedam Cohort 02 (Autumn 2027)"
                  required
                  className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-[11px] text-rose-600">
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              {/* Intake Academic Years */}
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Eligible Academic Years
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((yr) => {
                    const isSelected = academicYears.includes(yr);
                    const isLocked = intakeNumber > 1 && yr !== 1;
                    return (
                      <button
                        key={yr}
                        type="button"
                        disabled={isLocked}
                        onClick={() => toggleAcademicYear(yr)}
                        className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                          isSelected
                            ? "bg-purple-700 text-white"
                            : isLocked
                              ? "cursor-not-allowed bg-gray-100 text-gray-300"
                              : "bg-gray-100 text-foreground hover:bg-gray-200"
                        }`}
                      >
                        Year {yr}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {intakeNumber === 1
                    ? "Cohort 01 permits a mixed Year 1 / Year 2 intake."
                    : "Intake > 1 enforces first-year student eligibility only per database constraint."}
                </p>
              </div>

              {/* Planned Days & Sessions */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Planned Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={plannedDays}
                    onChange={(e) =>
                      setPlannedDays(parseInt(e.target.value, 10) || 180)
                    }
                    className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Planned Sessions
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={plannedSessions}
                    onChange={(e) =>
                      setPlannedSessions(parseInt(e.target.value, 10) || 26)
                    }
                    className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                  />
                </div>
              </div>

              {/* Summary */}
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Cohort Summary / Objective
                </label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Optional background notes or cohort objectives..."
                  className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
                >
                  {isSubmitting && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Create Cohort</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
