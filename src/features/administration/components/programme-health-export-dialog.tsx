"use client";

import React, { useState } from "react";
import {
  Download,
  FileSpreadsheet,
  FileCode,
  Loader2,
  X,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { exportProgrammeHealth } from "../actions/export-programme-health";
import type { ProgrammeHealthFilter } from "../types/reporting";
import { cn } from "@/lib/utils";

interface ProgrammeHealthExportDialogProps {
  filter: ProgrammeHealthFilter;
  cohortCode: string;
  trackCode?: string | null;
  canExport: boolean;
  className?: string;
}

export function ProgrammeHealthExportDialog({
  filter,
  cohortCode,
  trackCode,
  canExport,
  className,
}: ProgrammeHealthExportDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!canExport) return null;

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    setSuccessMessage(null);

    const result = await exportProgrammeHealth({
      cohortId: filter.cohortId,
      trackId: filter.trackId,
      windowDays: filter.windowDays,
      format,
    });

    setIsExporting(false);

    if (!result.success || !result.data) {
      setError(result.error || "Failed to generate report export.");
      return;
    }

    try {
      const mimeType =
        format === "json"
          ? "application/json;charset=utf-8;"
          : "text/csv;charset=utf-8;";
      const blob = new Blob([result.data], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", result.fileName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSuccessMessage(
        `Successfully exported report as ${format.toUpperCase()} (${result.rowCount ?? 0} records/lines).`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to initiate file download.",
      );
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          setError(null);
          setSuccessMessage(null);
        }}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90",
          className,
        )}
        aria-label="Export Programme Health Report"
      >
        <Download className="size-3.5" aria-hidden="true" />
        <span>Export Report</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-dialog-title"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border/80 pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet
                  className="size-5 text-primary"
                  aria-hidden="true"
                />
                <h3
                  id="export-dialog-title"
                  className="text-base font-bold text-foreground"
                >
                  Export Programme Health Report
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Close dialog"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scope Summary */}
            <div className="mt-4 space-y-1 rounded-xl border border-border/60 bg-muted/40 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Cohort:</span>
                <strong className="font-semibold text-foreground">
                  {cohortCode}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Curriculum Track:</span>
                <strong className="font-semibold text-foreground">
                  {trackCode ? trackCode : "Cohort-Wide (All Tracks)"}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Window:</span>
                <strong className="font-semibold text-foreground">
                  {filter.windowDays
                    ? `Last ${filter.windowDays} Days`
                    : "Cohort-to-Date"}
                </strong>
              </div>
            </div>

            {/* Format Selector */}
            <div className="mt-4 space-y-2">
              <label className="text-xs font-semibold text-muted-foreground">
                Export Format
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat("csv")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-bold transition-all",
                    format === "csv"
                      ? "border-primary bg-primary/10 text-primary shadow-card"
                      : "border-border/80 text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                  )}
                >
                  <FileSpreadsheet className="size-4" aria-hidden="true" />
                  <span>CSV (Spreadsheets)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormat("json")}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-bold transition-all",
                    format === "json"
                      ? "border-primary bg-primary/10 text-primary shadow-card"
                      : "border-border/80 text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                  )}
                >
                  <FileCode className="size-4" aria-hidden="true" />
                  <span>JSON (Raw Payload)</span>
                </button>
              </div>
            </div>

            {/* Privacy and Formula Sanitization Notice */}
            <div className="mt-4 space-y-1 rounded-xl border border-border/50 bg-muted/20 p-3 text-[11px] text-muted-foreground">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldCheck
                  className="size-3.5 text-primary"
                  aria-hidden="true"
                />
                <span>Security & Privacy Controls</span>
              </div>
              <p>
                • Formula injection protection: Spreadsheet formula triggers (=,
                +, -, @) are sanitized.
              </p>
              <p>
                • Confidential pastoral notes and raw student disputes are
                strictly excluded.
              </p>
            </div>

            {/* Error / Success Messages */}
            {error && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            )}

            {successMessage && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Actions */}
            <div className="mt-6 flex items-center justify-end gap-2 border-t border-border/80 pt-3">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-50"
              >
                {isExporting ? (
                  <>
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Generating...</span>
                  </>
                ) : (
                  <>
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>Download {format.toUpperCase()}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
