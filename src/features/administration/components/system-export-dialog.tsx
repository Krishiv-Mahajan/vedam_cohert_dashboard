"use client";

import React, { useState, useTransition } from "react";
import {
  X,
  Download,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { exportSystemSettings } from "../actions/export-system-settings";

interface SystemExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SystemExportDialog({
  isOpen,
  onClose,
}: SystemExportDialogProps) {
  const [format, setFormat] = useState<"json" | "csv">("json");
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleExport = () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    startTransition(async () => {
      const res = await exportSystemSettings(format);
      if (res.success && res.data) {
        // Trigger client-side file download
        const blob = new Blob([res.data], {
          type:
            format === "json" ? "application/json" : "text/csv;charset=utf-8;",
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = res.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        setSuccessMessage(
          `Successfully exported ${res.count || 0} settings as ${format.toUpperCase()}.`,
        );
      } else {
        setErrorMessage(res.error || "Failed to generate export.");
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-purple-600" />
            <h3 className="text-base font-bold text-foreground">
              Export System Settings
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <p className="text-xs text-muted-foreground">
            Generate an authorized audit export of all technical configuration
            settings.
          </p>

          <div className="text-2xs rounded-xl border border-purple-100 bg-purple-50/50 p-3 text-purple-900">
            <strong>Security Boundary:</strong> Technical credentials, API keys,
            and private keys are strictly excluded and never appear in exports.
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground">
              Export Format
            </label>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <label
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
                  format === "json"
                    ? "border-purple-600 bg-purple-50 text-purple-900"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                <input
                  type="radio"
                  name="format"
                  value="json"
                  checked={format === "json"}
                  onChange={() => setFormat("json")}
                  className="sr-only"
                />
                <FileText className="h-4 w-4" />
                <span>JSON Format</span>
              </label>

              <label
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
                  format === "csv"
                    ? "border-purple-600 bg-purple-50 text-purple-900"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                <input
                  type="radio"
                  name="format"
                  value="csv"
                  checked={format === "csv"}
                  onChange={() => setFormat("csv")}
                  className="sr-only"
                />
                <FileText className="h-4 w-4" />
                <span>CSV Spreadsheet</span>
              </label>
            </div>
          </div>

          {errorMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-700 disabled:opacity-50"
            >
              {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <Download className="h-3.5 w-3.5" />
              <span>Download Export</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
