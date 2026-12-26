"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, AlertCircle, Loader2, X } from "lucide-react";
import { draftCalendarVersion } from "../actions/draft-calendar-version";
import {
  COMMON_TIMEZONES,
  type DraftCalendarVersionInput,
} from "../types/cohorts";

interface DraftCalendarDialogProps {
  cohortId: string;
  defaultTimezone?: string;
  canDraft: boolean;
}

export function DraftCalendarDialog({
  cohortId,
  defaultTimezone = "Asia/Kolkata",
  canDraft,
}: DraftCalendarDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [startDate, setStartDate] = useState("");
  const [timezone, setTimezone] = useState(defaultTimezone);
  const [changeReason, setChangeReason] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});

    const payload: DraftCalendarVersionInput = {
      cohortId,
      startDate,
      timezone,
      changeReason: changeReason.trim(),
    };

    const res = await draftCalendarVersion(payload);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error ?? "Failed to draft calendar version.");
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      return;
    }

    setIsOpen(false);
    setStartDate("");
    setChangeReason("");
    router.refresh();
  };

  if (!canDraft) return null;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 transition-colors hover:bg-purple-100"
      >
        <CalendarPlus className="h-3.5 w-3.5" />
        <span>Draft New Calendar Version</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl bg-card p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Draft Calendar Version
                </h3>
                <p className="text-xs text-muted-foreground">
                  Propose start date, timezone, and calendar revision rationale.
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
              {/* Start Date */}
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Cohort Start Date <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                />
                {fieldErrors.startDate && (
                  <p className="mt-1 text-[11px] text-rose-600">
                    {fieldErrors.startDate}
                  </p>
                )}
              </div>

              {/* Timezone */}
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Programme Timezone <span className="text-rose-500">*</span>
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                {fieldErrors.timezone && (
                  <p className="mt-1 text-[11px] text-rose-600">
                    {fieldErrors.timezone}
                  </p>
                )}
              </div>

              {/* Change Reason */}
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Change Reason / Revision Rationale{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="Explain why this calendar schedule is being proposed or revised..."
                  required
                  className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                />
                {fieldErrors.changeReason && (
                  <p className="mt-1 text-[11px] text-rose-600">
                    {fieldErrors.changeReason}
                  </p>
                )}
              </div>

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
                  <span>Create Draft</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
