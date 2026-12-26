"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, AlertCircle, Loader2, X } from "lucide-react";
import { cancelImportJob } from "../actions/cancel-import-job";

interface CancelImportDialogProps {
  jobId: string;
  sourceReference: string;
  canCancel: boolean;
}

export function CancelImportDialog({
  jobId,
  sourceReference,
  canCancel,
}: CancelImportDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleCancel = async () => {
    setIsSubmitting(true);
    setError(null);

    const res = await cancelImportJob(jobId, reason.trim() || undefined);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || "Failed to cancel import job");
      return;
    }

    setIsOpen(false);
    router.refresh();
  };

  if (!canCancel) {
    return null;
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium text-zinc-700 shadow-xs transition-colors hover:bg-muted hover:text-foreground"
      >
        <Ban className="h-3.5 w-3.5 text-muted-foreground" />
        <span>Cancel Import</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative max-h-[90vh] w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <Ban className="h-5 w-5 text-muted-foreground" />
                <h3 className="text-base font-semibold text-foreground">
                  Cancel Import Job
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

            <div className="mt-4 space-y-3 text-xs text-muted-foreground">
              <p>Are you sure you want to cancel the import job for:</p>
              <p className="rounded-md border border-border bg-muted p-2 font-mono font-medium text-zinc-800">
                {sourceReference}
              </p>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700 uppercase">
                  Cancellation Reason (Optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Superseded by v3 plan or cancelled by lead"
                  className="block w-full rounded-lg border border-border px-3 py-2 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-zinc-100 pt-4">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={isSubmitting}
                className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-muted"
              >
                Keep Job
              </button>
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-900 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Cancelling...</span>
                  </>
                ) : (
                  <>
                    <Ban className="h-3.5 w-3.5" />
                    <span>Confirm Cancel</span>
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
