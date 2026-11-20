"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, AlertCircle, Loader2, X, FileEdit } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reviseApprovalRequest } from "../actions/revise-approval-request";
import type { ApprovalRequestDetail } from "../types/approvals";

interface ReviseApprovalDialogProps {
  request: ApprovalRequestDetail;
  triggerButton?: React.ReactNode;
}

export function ReviseApprovalDialog({
  request,
  triggerButton,
}: ReviseApprovalDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Form state pre-populated with current request fields
  const [title, setTitle] = useState(request.title);
  const [summary, setSummary] = useState(request.summary || "");
  const [reason, setReason] = useState("");
  const [payloadText, setPayloadText] = useState(
    JSON.stringify(request.payload || {}, null, 2),
  );

  const resetForm = () => {
    setTitle(request.title);
    setSummary(request.summary || "");
    setReason("");
    setPayloadText(JSON.stringify(request.payload || {}, null, 2));
    setError(null);
    setFieldErrors({});
  };

  const handleOpen = () => {
    resetForm();
    setIsOpen(true);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setIsOpen(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});

    let parsedPayload: Record<string, unknown> = {};
    try {
      if (payloadText.trim()) {
        const parsed = JSON.parse(payloadText);
        if (
          typeof parsed !== "object" ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          setFieldErrors((prev) => ({
            ...prev,
            payload: "Payload must be a valid JSON object.",
          }));
          setIsSubmitting(false);
          return;
        }
        parsedPayload = parsed as Record<string, unknown>;
      }
    } catch {
      setFieldErrors((prev) => ({
        ...prev,
        payload: "Invalid JSON syntax in payload field.",
      }));
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await reviseApprovalRequest({
        requestId: request.id,
        title: title.trim(),
        summary: summary.trim() || undefined,
        payload: parsedPayload,
        reason: reason.trim(),
      });

      if (!res.success) {
        if (res.fieldErrors) {
          setFieldErrors(res.fieldErrors);
        }
        setError(res.error || "Failed to submit revision.");
        setIsSubmitting(false);
        return;
      }

      setIsOpen(false);
      resetForm();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {triggerButton ? (
        <span onClick={handleOpen}>{triggerButton}</span>
      ) : (
        <Button onClick={handleOpen} size="sm" className="gap-1.5 shadow-sm">
          <RefreshCw className="h-3.5 w-3.5" />
          Submit Revision
        </Button>
      )}

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-foreground">
                  <FileEdit className="h-5 w-5 text-amber-500" />
                  Revise Approval Request
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Submitting will bump request version from{" "}
                  {request.request_version} to {request.request_version + 1} and
                  return status to pending review.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting}
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold">Revision Failed</p>
                  <p className="mt-0.5">{error}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Revision Reason (Mandatory) */}
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Revision Reason & Changes Summary{" "}
                  <span className="text-destructive">*</span>
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain how you addressed the reviewer's requested changes..."
                  maxLength={2000}
                  required
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {fieldErrors.reason && (
                  <p className="mt-0.5 text-[11px] text-destructive">
                    {fieldErrors.reason}
                  </p>
                )}
                <span className="text-[10px] text-muted-foreground">
                  {reason.length}/2,000 characters • Recorded in audit trail
                </span>
              </div>

              {/* Title */}
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Updated Title <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  required
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {fieldErrors.title && (
                  <p className="mt-0.5 text-[11px] text-destructive">
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              {/* Summary */}
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Updated Description / Justification
                </label>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  maxLength={1000}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                <span className="text-[10px] text-muted-foreground">
                  {summary.length}/1,000 characters
                </span>
              </div>

              {/* Payload JSON */}
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Structured Payload (JSON)
                </label>
                <textarea
                  rows={5}
                  value={payloadText}
                  onChange={(e) => setPayloadText(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {fieldErrors.payload && (
                  <p className="mt-0.5 text-[11px] text-destructive">
                    {fieldErrors.payload}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClose}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Submitting Revision...
                    </>
                  ) : (
                    "Confirm & Submit Revision"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
