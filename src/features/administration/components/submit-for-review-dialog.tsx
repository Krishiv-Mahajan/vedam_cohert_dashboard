"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send, X, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitPolicyForReview } from "../actions/submit-policy-for-review";
import type { PolicyVersionDetail } from "../types/policies";

interface SubmitForReviewDialogProps {
  isOpen: boolean;
  onClose: () => void;
  version: PolicyVersionDetail;
}

export function SubmitForReviewDialog({
  isOpen,
  onClose,
  version,
}: SubmitForReviewDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [notes, setNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    startTransition(async () => {
      const result = await submitPolicyForReview({
        versionId: version.id,
        notes: notes.trim() || undefined,
      });

      if (!result.success) {
        setErrorMessage(
          result.error ?? "Failed to submit policy version for review.",
        );
      } else {
        onClose();
        router.refresh();
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-review-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={() => !isPending && onClose()}
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-100 bg-amber-50 text-amber-700">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="submit-review-title"
                className="text-lg font-bold text-foreground"
              >
                Submit for Governance Review
              </h2>
              <p className="text-xs text-muted-foreground">
                Move version {version.version_number} to in_review status.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1 font-medium">{errorMessage}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Submitting version <strong>v{version.version_number}</strong> of{" "}
            <strong>{version.policy_title}</strong> signals that the
            configuration and public summary are ready for independent review by
            the Governance Council.
          </p>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="submission-notes"
                className="block text-xs font-semibold text-foreground"
              >
                Submission Notes / Reviewer Context (Optional)
              </label>
              <span className="text-[11px] text-muted-foreground">
                {notes.length} / 1000
              </span>
            </div>
            <textarea
              id="submission-notes"
              rows={4}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isPending}
              placeholder="Highlight any rule adjustments, thresholds, or open questions for reviewers..."
              className="mt-1.5 block w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
            />
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending}
              className="bg-amber-600 font-semibold text-white hover:bg-amber-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  <span>Submitting...</span>
                </>
              ) : (
                <span>Submit for Review</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
