"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { PauseCircle, AlertCircle, Loader2, X } from "lucide-react";
import { addCalendarPause } from "../actions/add-calendar-pause";
import type { AddCalendarPauseInput } from "../types/cohorts";

interface AddPauseDialogProps {
  calendarVersionId: string;
  versionNumber: number;
  canManage: boolean;
}

export function AddPauseDialog({
  calendarVersionId,
  versionNumber,
  canManage,
}: AddPauseDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});

    const payload: AddCalendarPauseInput = {
      calendarVersionId,
      startDate,
      endDate: endDate || startDate,
      reason: reason.trim(),
    };

    const res = await addCalendarPause(payload);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error ?? "Failed to add calendar pause.");
      if (res.fieldErrors) setFieldErrors(res.fieldErrors);
      return;
    }

    setIsOpen(false);
    setStartDate("");
    setEndDate("");
    setReason("");
    router.refresh();
  };

  if (!canManage) return null;

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-100"
      >
        <PauseCircle className="h-3 w-3 text-amber-600" />
        <span>Add Pause</span>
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
                  Schedule Calendar Pause
                </h3>
                <p className="text-xs text-muted-foreground">
                  Adds a pause window to Calendar Version v{versionNumber}.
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
                {/* Pause Start Date */}
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (!endDate || endDate < e.target.value) {
                        setEndDate(e.target.value);
                      }
                    }}
                    required
                    className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                  />
                  {fieldErrors.startDate && (
                    <p className="mt-1 text-[11px] text-rose-600">
                      {fieldErrors.startDate}
                    </p>
                  )}
                </div>

                {/* Pause End Date */}
                <div>
                  <label className="block text-xs font-semibold text-foreground">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                  />
                  {fieldErrors.endDate && (
                    <p className="mt-1 text-[11px] text-rose-600">
                      {fieldErrors.endDate}
                    </p>
                  )}
                </div>
              </div>

              {/* Pause Reason */}
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Pause Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Festival recess, national holiday, mid-cohort break..."
                  required
                  className="mt-1 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                />
                {fieldErrors.reason && (
                  <p className="mt-1 text-[11px] text-rose-600">
                    {fieldErrors.reason}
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                >
                  {isSubmitting && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Save Pause</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
