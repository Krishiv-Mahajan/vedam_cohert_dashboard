"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { AlertTriangle, Loader2, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { classifyRepositoryAction } from "../actions/classify-repository";
import {
  REPOSITORY_CATEGORIES,
  getRepositoryEligibilityMeta,
  type RepositoryCategory,
  type RepositorySummary,
} from "../types/issues";

interface ClassifyRepositoryDialogProps {
  repository: RepositorySummary | null;
  onClose: () => void;
  onClassified: () => void;
}

export function ClassifyRepositoryDialog({
  repository,
  onClose,
  onClassified,
}: ClassifyRepositoryDialogProps) {
  const currentCat = repository?.currentClassification?.category ?? null;
  const defaultNextCategory: RepositoryCategory =
    currentCat === "practice"
      ? "listed"
      : currentCat === "listed"
        ? "verified"
        : "practice";

  const [category, setCategory] =
    useState<RepositoryCategory>(defaultNextCategory);
  const [reason, setReason] = useState("");
  const [effectiveFromLocal, setEffectiveFromLocal] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();
  const selectRef = useRef<HTMLSelectElement>(null);
  const isPendingRef = useRef(isPending);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    isPendingRef.current = isPending;
    onCloseRef.current = onClose;
  });

  const isOpen = Boolean(repository);

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    selectRef.current?.focus();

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

  if (!repository) return null;

  const isRevocation = currentCat === "verified" && category !== "verified";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    let effectiveFromIso: string | null = null;
    if (effectiveFromLocal.trim()) {
      const parsed = new Date(effectiveFromLocal);
      if (Number.isNaN(parsed.getTime())) {
        setFieldErrors({
          effectiveFrom: ["Enter a valid date and time."],
        });
        return;
      }
      effectiveFromIso = parsed.toISOString();
    }

    startTransition(async () => {
      const result = await classifyRepositoryAction({
        repositoryId: repository.id,
        category,
        reason: reason.trim(),
        effectiveFrom: effectiveFromIso,
      });

      if (result.ok) {
        onClassified();
      } else {
        setErrorMessage(result.message);
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      }
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="classify-repo-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-pop">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="classify-repo-title"
              className="font-heading text-lg font-bold text-foreground"
            >
              Update Repository Eligibility
            </h2>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {repository.fullName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-muted/60 p-3.5 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <p>
              Eligibility periods are append-only and{" "}
              <strong className="text-foreground">never retroactive</strong>.
              Newly verified repositories never credit PRs merged before the
              effective start timestamp.
            </p>
          </div>
        </div>

        {isRevocation && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
            <p>
              Moving a repository out of <strong>verified</strong> status ends
              the current period as a recorded revocation while preserving full
              historical eligibility records.
            </p>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="repo-category-select"
              className="block text-xs font-semibold text-foreground"
            >
              Target eligibility category
            </label>
            <select
              ref={selectRef}
              id="repo-category-select"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as RepositoryCategory)
              }
              disabled={isPending}
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-ring/30 focus:outline-none"
            >
              {REPOSITORY_CATEGORIES.map((cat) => {
                const meta = getRepositoryEligibilityMeta(cat);
                const disabled = cat === currentCat;
                return (
                  <option key={cat} value={cat} disabled={disabled}>
                    {meta.label} — {meta.shortBadge}
                    {disabled ? " (current)" : ""}
                  </option>
                );
              })}
            </select>
            {fieldErrors.category && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.category[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="repo-effective-from"
              className="block text-xs font-semibold text-foreground"
            >
              Effective start (optional — defaults to now)
            </label>
            <input
              id="repo-effective-from"
              type="datetime-local"
              value={effectiveFromLocal}
              onChange={(e) => setEffectiveFromLocal(e.target.value)}
              disabled={isPending}
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-ring/30 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Entered in your local browser timezone; stored and displayed in
              UTC. Past dates are rejected by the database.
            </p>
            {fieldErrors.effectiveFrom && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.effectiveFrom[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="repo-classify-reason"
              className="block text-xs font-semibold text-foreground"
            >
              Governance rationale (required)
            </label>
            <textarea
              id="repo-classify-reason"
              rows={3}
              required
              minLength={3}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isPending}
              placeholder="Document license, maintainer review, CI/test readiness, or reason for status change..."
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-ring/30 focus:outline-none"
            />
            {fieldErrors.reason && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.reason[0]}
              </p>
            )}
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
            <Button
              type="submit"
              size="sm"
              disabled={isPending || category === currentCat}
            >
              {isPending && (
                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
              )}
              Save Classification
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
