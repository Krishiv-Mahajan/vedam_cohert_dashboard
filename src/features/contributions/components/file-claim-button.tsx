"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileCheck2, X } from "lucide-react";
import { fileContributionClaimAction } from "../actions/file-contribution-claim";
import type { ClaimPullRequestState } from "../types/claims";
import type { EligibilityPreview } from "../types/recorded-pull-requests";

interface FileClaimButtonProps {
  pullRequestId: string;
  pullRequestTitle?: string;
  repositoryName: string;
  pullRequestNumber: number;
  pullRequestState: ClaimPullRequestState;
  eligibilityPreview?: EligibilityPreview;
}

export function FileClaimButton({
  pullRequestId,
  pullRequestTitle,
  repositoryName,
  pullRequestNumber,
  pullRequestState,
  eligibilityPreview,
}: FileClaimButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [issueLink, setIssueLink] = useState("");
  const [issueContext, setIssueContext] = useState(pullRequestTitle ?? "");
  const [testNotes, setTestNotes] = useState("");
  const [attributionNotes, setAttributionNotes] = useState("");
  const [submittedConfirmation, setSubmittedConfirmation] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const contextRef = useRef<HTMLInputElement>(null);
  const isPendingRef = useRef(isPending);

  useEffect(() => {
    isPendingRef.current = isPending;
  }, [isPending]);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    contextRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isPendingRef.current) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [open]);

  if (pullRequestState === "closed") {
    return null;
  }

  const isMerged = pullRequestState === "merged";

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedIssueLink = issueLink.trim();
    if (!trimmedIssueLink) {
      setError(
        "Please paste the issue link this PR closes (e.g. https://github.com/org/repo/issues/12).",
      );
      contextRef.current?.focus();
      return;
    }

    const combinedContext = issueContext.trim()
      ? `Issue: ${trimmedIssueLink}\n\n${issueContext.trim()}`
      : `Issue: ${trimmedIssueLink}`;

    startTransition(async () => {
      const result = await fileContributionClaimAction({
        pullRequestId,
        issueContext: combinedContext,
        testNotes,
        attributionNotes,
      });

      if (!result.ok) {
        setError(result.message ?? "Could not file contribution claim.");
        return;
      }

      setSubmittedConfirmation(true);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setSubmittedConfirmation(false);
          setIssueContext(pullRequestTitle ?? "");
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90"
      >
        <FileCheck2 className="size-3.5" aria-hidden="true" />
        {isMerged ? "File claim" : "Track claim"}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`file-claim-title-${pullRequestId}`}
        >
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-pop">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id={`file-claim-title-${pullRequestId}`}
                  className="font-heading text-lg font-bold text-foreground"
                >
                  {isMerged
                    ? "Submit contribution claim"
                    : "Track contribution claim"}
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {repositoryName} · #{pullRequestNumber}
                  {isMerged
                    ? " — submits this merged pull request for staff verification."
                    : " — tracks this open pull request until it is merged."}
                </p>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={() => setOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {eligibilityPreview && (
              <div
                className={
                  eligibilityPreview.expectedAward === "zero"
                    ? "mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
                    : "mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
                }
              >
                <p className="font-semibold">
                  {eligibilityPreview.expectedAward === "zero"
                    ? "Expected award: 0 XP / 0 VC"
                    : "Eligible for verification"}
                </p>
                <p className="mt-0.5">{eligibilityPreview.reason}</p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                {error}
              </div>
            )}

            {submittedConfirmation ? (
              <div className="mt-4 space-y-4">
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900"
                >
                  <p className="font-semibold">Claim submitted</p>
                  <p className="mt-1 leading-relaxed">
                    A reviewer checks this within 3 working days; you&apos;ll
                    get a notification when there is an update.
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setSubmittedConfirmation(false);
                      setIssueLink("");
                      setTestNotes("");
                      setAttributionNotes("");
                    }}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor={`issue-link-${pullRequestId}`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Linked issue URL (required)
                  </label>
                  <input
                    ref={contextRef}
                    id={`issue-link-${pullRequestId}`}
                    type="url"
                    required
                    value={issueLink}
                    onChange={(e) => setIssueLink(e.target.value)}
                    placeholder="https://github.com/org/repo/issues/12"
                    className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Paste the issue link this PR closes, e.g.
                    github.com/org/repo/issues/12
                  </p>
                </div>

                <div>
                  <label
                    htmlFor={`issue-context-${pullRequestId}`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Summary &amp; issue context
                  </label>
                  <textarea
                    id={`issue-context-${pullRequestId}`}
                    rows={3}
                    value={issueContext}
                    onChange={(e) => setIssueContext(e.target.value)}
                    placeholder="Briefly describe what problem this PR solved."
                    className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`test-notes-${pullRequestId}`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Verification &amp; test notes (optional)
                  </label>
                  <textarea
                    id={`test-notes-${pullRequestId}`}
                    rows={2}
                    value={testNotes}
                    onChange={(e) => setTestNotes(e.target.value)}
                    placeholder="Checks, tests, or reproduction steps reviewers should inspect."
                    className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`attribution-notes-${pullRequestId}`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Co-author / attribution notes (optional)
                  </label>
                  <input
                    id={`attribution-notes-${pullRequestId}`}
                    type="text"
                    value={attributionNotes}
                    onChange={(e) => setAttributionNotes(e.target.value)}
                    placeholder="Any co-author split or external review notes."
                    className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setOpen(false)}
                    className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                  >
                    {isPending
                      ? "Submitting..."
                      : isMerged
                        ? "Submit for verification"
                        : "Save tracking claim"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
