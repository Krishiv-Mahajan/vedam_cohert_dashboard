"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, AlertCircle, Loader2, X, Zap } from "lucide-react";
import { executeImportJob } from "../actions/execute-import-job";

interface ExecuteImportDialogProps {
  jobId: string;
  sourceReference: string;
  totalRows: number;
  canExecute: boolean;
  status?: string;
}

export function ExecuteImportDialog({
  jobId,
  sourceReference,
  totalRows,
  canExecute,
  status,
}: ExecuteImportDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isResuming = status === "partially_failed";

  const handleExecute = async () => {
    setIsSubmitting(true);
    setError(null);

    const res = await executeImportJob(jobId);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || "Failed to execute import job");
      return;
    }

    setIsOpen(false);
    router.refresh();
  };

  if (!canExecute) {
    return null;
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors ${
          isResuming
            ? "bg-amber-600 hover:bg-amber-700"
            : "bg-purple-700 hover:bg-purple-800"
        }`}
      >
        <Zap className="h-3.5 w-3.5" />
        <span>
          {isResuming ? "Resume Import Execution" : "Execute & Apply Live"}
        </span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative max-h-[90vh] w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <Play className="h-5 w-5 text-purple-700" />
                <h3 className="text-base font-semibold text-foreground">
                  {isResuming
                    ? "Resume Partially Failed Import"
                    : "Execute Approved Import"}
                </h3>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-4 space-y-2 text-xs text-muted-foreground">
              <p>
                {isResuming
                  ? "You are resuming this partially failed import job. Rows that have already succeeded will not be duplicated. Only pending or fixed failed rows will be processed:"
                  : "You are about to execute the import job and apply all approved rows into live production tables:"}
              </p>
              <div className="space-y-1 rounded-md border border-border bg-muted p-3 font-mono text-xs text-zinc-800">
                <div>Source: {sourceReference}</div>
                <div>Staged Rows: {totalRows}</div>
              </div>
              <p className="text-muted-foreground">
                This operation is atomic and idempotent. Existing records with
                matching keys will be updated, new records created, and each
                record will be linked to this import job via{" "}
                <span className="font-mono text-zinc-700">
                  source_import_job_id
                </span>{" "}
                for immutable audit provenance.
              </p>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-zinc-100 pt-4">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={isSubmitting}
                className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecute}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-800 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Executing Live...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Confirm Execution</span>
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
