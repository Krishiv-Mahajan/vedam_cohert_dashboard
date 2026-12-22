"use client";

import React, { useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Loader2,
  X,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { exportAuditTrail } from "../actions/export-audit-trail";
import type { AuditFilterInput } from "../types/audit";

interface AuditExportDialogProps {
  currentFilters: Partial<AuditFilterInput>;
  canExport: boolean;
}

export function AuditExportDialog({
  currentFilters,
  canExport,
}: AuditExportDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [limit, setLimit] = useState<number>(500);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!canExport) return null;

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    setSuccessMessage(null);

    const result = await exportAuditTrail({
      ...currentFilters,
      format,
      limit,
    });

    setIsExporting(false);

    if (!result.success || !result.data) {
      setError(result.error || "Failed to generate audit export");
      return;
    }

    // Trigger browser file download
    try {
      const mimeType =
        format === "json" ? "application/json" : "text/csv;charset=utf-8;";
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
        `Successfully exported ${result.rowCount ?? 0} audit records as ${format.toUpperCase()}`,
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to download export file",
      );
    }
  };

  return (
    <>
      <button
        onClick={() => {
          setIsOpen(true);
          setError(null);
          setSuccessMessage(null);
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-card px-3.5 py-2 text-xs font-semibold text-purple-800 shadow-card transition-colors hover:bg-purple-50"
      >
        <Download className="h-3.5 w-3.5 text-purple-700" />
        <span>Export Audit Scope</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative max-h-[90vh] w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-purple-700" />
                <h3 className="text-base font-bold text-foreground">
                  Export Authorized Audit Scope
                </h3>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Error & Success Messages */}
            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successMessage && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Explanatory Context */}
            <div className="mt-4 space-y-2 text-xs text-muted-foreground">
              <p>
                Under governance standards (A07), audit exports obey the exact
                same scope enforcement as the screen. Personal credentials,
                secrets, and raw tokens are strictly excluded.
              </p>
            </div>

            {/* Export Configuration Form */}
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 uppercase">
                  File Format
                </label>
                <div className="mt-1 flex gap-4">
                  <label className="flex items-center gap-2 text-xs text-zinc-800">
                    <input
                      type="radio"
                      name="exportFormat"
                      value="csv"
                      checked={format === "csv"}
                      onChange={() => setFormat("csv")}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <span>CSV (Spreadsheet Compatible)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-zinc-800">
                    <input
                      type="radio"
                      name="exportFormat"
                      value="json"
                      checked={format === "json"}
                      onChange={() => setFormat("json")}
                      className="text-purple-600 focus:ring-purple-500"
                    />
                    <span>Structured JSON</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 uppercase">
                  Export Limit (Bounded Batch)
                </label>
                <select
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                >
                  <option value={100}>Top 100 Events</option>
                  <option value={250}>Top 250 Events</option>
                  <option value={500}>Top 500 Events (Recommended)</option>
                  <option value={1000}>Top 1,000 Events (Maximum)</option>
                </select>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 flex items-center justify-end gap-3 border-t border-zinc-100 pt-4">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={isExporting}
                className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExport}
                disabled={isExporting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Exporting Scope...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Download File</span>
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
