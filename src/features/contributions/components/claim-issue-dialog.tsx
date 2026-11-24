"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { AlertTriangle, Info, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { claimIssueAction } from "../actions/claim-issue";
import type { ActionErrorCode, CuratedIssueItem } from "../types/issues";

interface ClaimIssueDialogProps {
  issue: CuratedIssueItem | null;
  claimDurationDays: number | null;
  onClose: () => void;
  onClaimed: () => void;
}

export function ClaimIssueDialog({
  issue,
  claimDurationDays,
  onClose,
  onClaimed,
}: ClaimIssueDialogProps) {
  const [note, setNote] = useState("");
  const [errorState, setErrorState] = useState<{
    code: ActionErrorCode;
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const isPendingRef = useRef(isPending);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    isPendingRef.current = isPending;
    onCloseRef.current = onClose;
  });

  const isOpen = Boolean(issue);

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    noteRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPendingRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus();
      }
    };
  }, [isOpen]);

  if (!issue) return null;

  const isReclaimingStale = issue.claimState === "stale_reclaimable";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorState(null);

    startTransition(async () => {
      const result = await claimIssueAction({
        issueId: issue.id,
        note: note.trim() || null,
      });

      if (result.ok) {
        setNote("");
        onClaimed();
      } else {
        setErrorState({ code: result.code, message: result.message });
      }
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-issue-dialog-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-pop">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="claim-issue-dialog-title"
              className="font-heading text-lg font-bold text-foreground"
            >
              {isReclaimingStale
                ? "Reclaim Expired Issue"
                : "Record Local Work Intent"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {issue.repository.fullName} #{issue.githubIssueNumber} —{" "}
              {issue.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-relaxed text-amber-950">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">
                Local cohort coordination only — not an upstream assignment
              </p>
              <p className="mt-1 opacity-90">
                Recording intent prevents duplicate work inside Vedam. Always
                check the upstream GitHub thread and follow maintainer rules
                before opening a pull request.
                {claimDurationDays
                  ? ` Active claims expire automatically after ${claimDurationDays} days.`
                  : " Expiry duration is governed by the approved issue_claims policy."}
              </p>
            </div>
          </div>
        </div>

        {errorState && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 text-xs text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {errorState.code === "policy_blocked"
                  ? "Claiming Paused (Policy Gate)"
                  : "Unable to record claim"}
              </p>
              <p className="mt-0.5">{errorState.message}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="claim-coordination-note"
              className="block text-xs font-semibold text-foreground"
            >
              Coordination note (optional)
            </label>
            <textarea
              ref={noteRef}
              id="claim-coordination-note"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={isPending}
              placeholder="e.g., Reproducing locally and reviewing upstream contributing guidelines..."
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/30 focus:outline-none"
            />
            <p className="mt-1 text-right text-[11px] text-muted-foreground">
              {note.length} / 1,000
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending && (
                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
              )}
              {isReclaimingStale ? "Reclaim Issue" : "Record Intent"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
