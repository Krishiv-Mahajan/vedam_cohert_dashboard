"use client";

import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { upsertCuratedIssueAction } from "../actions/upsert-curated-issue";
import {
  CURATED_ISSUE_STATUSES,
  MISSION_DIFFICULTIES,
  type CuratedIssueItem,
  type CuratedIssueStatus,
  type MissionDifficulty,
  type RepositorySummary,
  type TrackOption,
} from "../types/issues";

interface CuratedIssueFormDialogProps {
  isOpen: boolean;
  editingIssue: CuratedIssueItem | null;
  repositories: RepositorySummary[];
  tracks: TrackOption[];
  allowedTrackIds: string[] | null; // null = unrestricted (global/repo curator)
  onClose: () => void;
  onSaved: () => void;
}

export function CuratedIssueFormDialog({
  isOpen,
  editingIssue,
  repositories,
  tracks,
  allowedTrackIds,
  onClose,
  onSaved,
}: CuratedIssueFormDialogProps) {
  const selectableTracks =
    allowedTrackIds === null
      ? tracks
      : tracks.filter((t) => allowedTrackIds.includes(t.id));

  // Ensure editing an issue whose parent repository lies beyond the paged repo
  // list still renders its immutable repository option in the disabled select.
  const repoOptions = useMemo(() => {
    const base = repositories.map((r) => ({
      id: r.id,
      fullName: r.fullName,
      isArchived: r.isArchived,
      isDeleted: r.isDeleted,
    }));
    if (editingIssue && !base.some((r) => r.id === editingIssue.repositoryId)) {
      base.unshift({
        id: editingIssue.repositoryId,
        fullName: editingIssue.repository.fullName,
        isArchived: editingIssue.repository.isArchived,
        isDeleted: editingIssue.repository.isDeleted,
      });
    }
    return base;
  }, [repositories, editingIssue]);

  const [repositoryId, setRepositoryId] = useState(
    editingIssue?.repositoryId ?? repoOptions[0]?.id ?? "",
  );
  const [githubIssueNumber, setGithubIssueNumber] = useState(
    editingIssue ? String(editingIssue.githubIssueNumber) : "",
  );
  const [title, setTitle] = useState(editingIssue?.title ?? "");
  const [htmlUrl, setHtmlUrl] = useState(editingIssue?.htmlUrl ?? "");
  const [trackId, setTrackId] = useState(
    editingIssue
      ? (editingIssue.trackId ?? "")
      : allowedTrackIds === null
        ? ""
        : (selectableTracks[0]?.id ?? ""),
  );
  const [difficulty, setDifficulty] = useState<string>(
    editingIssue ? (editingIssue.difficulty ?? "") : "standard",
  );
  const [status, setStatus] = useState<CuratedIssueStatus>(
    editingIssue?.status ?? "open",
  );
  const [scopeNotes, setScopeNotes] = useState(editingIssue?.scopeNotes ?? "");
  const [setupNotes, setSetupNotes] = useState(editingIssue?.setupNotes ?? "");
  const [acceptanceCriteria, setAcceptanceCriteria] = useState(
    editingIssue?.acceptanceCriteria ?? "",
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();
  const repoSelectRef = useRef<HTMLSelectElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const isPendingRef = useRef(isPending);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    isPendingRef.current = isPending;
    onCloseRef.current = onClose;
  });

  const isEditing = Boolean(editingIssue);

  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (isEditing) {
      titleInputRef.current?.focus();
    } else {
      repoSelectRef.current?.focus();
    }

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
  }, [isOpen, isEditing]);

  if (!isOpen) return null;

  const selectedRepoName =
    repoOptions.find((r) => r.id === repositoryId)?.fullName ?? "owner/repo";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const parsedNumber = Number(githubIssueNumber);
    if (!Number.isInteger(parsedNumber) || parsedNumber <= 0) {
      setFieldErrors({
        githubIssueNumber: ["Enter a positive whole GitHub issue number."],
      });
      return;
    }

    startTransition(async () => {
      const result = await upsertCuratedIssueAction({
        id: editingIssue?.id,
        repositoryId: editingIssue?.repositoryId ?? repositoryId,
        githubIssueNumber: editingIssue?.githubIssueNumber ?? parsedNumber,
        title: title.trim(),
        htmlUrl: htmlUrl.trim(),
        trackId: trackId || null,
        difficulty: (difficulty || null) as MissionDifficulty | null,
        scopeNotes: scopeNotes.trim() || null,
        setupNotes: setupNotes.trim() || null,
        acceptanceCriteria: acceptanceCriteria.trim() || null,
        status,
      });

      if (result.ok) {
        onSaved();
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
      aria-labelledby="curated-issue-form-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-pop">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="curated-issue-form-title"
              className="font-heading text-lg font-bold text-foreground"
            >
              {isEditing ? "Edit Curated Issue" : "Curate New Issue"}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Add clear scope, setup guidance, and acceptance criteria for
              learners. Database RLS enforces track and repository curator
              scope.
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

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="curated-repo-select"
                className="block text-xs font-semibold text-foreground"
              >
                Registered repository
              </label>
              <select
                ref={repoSelectRef}
                id="curated-repo-select"
                required
                value={repositoryId}
                onChange={(e) => setRepositoryId(e.target.value)}
                disabled={isPending || isEditing}
                className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-70"
              >
                {repoOptions.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.fullName}
                    {repo.isArchived ? " (Archived)" : ""}
                    {repo.isDeleted ? " (Unavailable)" : ""}
                  </option>
                ))}
              </select>
              {isEditing && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Locked after curation to preserve claim history.
                </p>
              )}
              {fieldErrors.repositoryId && (
                <p className="mt-1 text-xs text-destructive">
                  {fieldErrors.repositoryId[0]}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="curated-issue-number"
                className="block text-xs font-semibold text-foreground"
              >
                GitHub issue number
              </label>
              <input
                id="curated-issue-number"
                type="number"
                min={1}
                step={1}
                required
                value={githubIssueNumber}
                onChange={(e) => setGithubIssueNumber(e.target.value)}
                disabled={isPending || isEditing}
                placeholder="42"
                className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-70"
              />
              {fieldErrors.githubIssueNumber && (
                <p className="mt-1 text-xs text-destructive">
                  {fieldErrors.githubIssueNumber[0]}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="curated-issue-title"
              className="block text-xs font-semibold text-foreground"
            >
              Issue title
            </label>
            <input
              ref={titleInputRef}
              id="curated-issue-title"
              type="text"
              required
              minLength={1}
              maxLength={300}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isPending}
              placeholder="Fix pagination edge case on empty search results"
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.title[0]}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="curated-issue-url"
              className="block text-xs font-semibold text-foreground"
            >
              Upstream GitHub issue URL (HTTPS)
            </label>
            <input
              id="curated-issue-url"
              type="url"
              required
              value={htmlUrl}
              onChange={(e) => setHtmlUrl(e.target.value)}
              disabled={isPending}
              placeholder={`https://github.com/${selectedRepoName}/issues/${githubIssueNumber || "42"}`}
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Must match{" "}
              <code className="font-mono">
                https://github.com/{selectedRepoName}/issues/
                {githubIssueNumber || "<number>"}
              </code>
              .
            </p>
            {fieldErrors.htmlUrl && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.htmlUrl[0]}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="curated-issue-track"
                className="block text-xs font-semibold text-foreground"
              >
                Track
              </label>
              <select
                id="curated-issue-track"
                value={trackId}
                onChange={(e) => setTrackId(e.target.value)}
                disabled={isPending}
                className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                {allowedTrackIds === null && (
                  <option value="">General / No specific track</option>
                )}
                {selectableTracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {allowedTrackIds === null && (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Leave as General for cross-track issues; students can filter
                  them under General / Untracked.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="curated-issue-difficulty"
                className="block text-xs font-semibold text-foreground"
              >
                Difficulty
              </label>
              <select
                id="curated-issue-difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                disabled={isPending}
                className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="">Unspecified</option>
                {MISSION_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d.charAt(0).toUpperCase() + d.slice(1)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="curated-issue-status"
                className="block text-xs font-semibold text-foreground"
              >
                Status
              </label>
              <select
                id="curated-issue-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as CuratedIssueStatus)
                }
                disabled={isPending}
                className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
              >
                {CURATED_ISSUE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="curated-scope-notes"
              className="block text-xs font-semibold text-foreground"
            >
              Scope notes
            </label>
            <textarea
              id="curated-scope-notes"
              rows={2}
              maxLength={10000}
              value={scopeNotes}
              onChange={(e) => setScopeNotes(e.target.value)}
              disabled={isPending}
              placeholder="Summarize what is in scope and out of scope..."
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div>
            <label
              htmlFor="curated-setup-notes"
              className="block text-xs font-semibold text-foreground"
            >
              Local setup notes
            </label>
            <textarea
              id="curated-setup-notes"
              rows={2}
              maxLength={10000}
              value={setupNotes}
              onChange={(e) => setSetupNotes(e.target.value)}
              disabled={isPending}
              placeholder="Prerequisites, test commands, or local environment tips..."
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>

          <div>
            <label
              htmlFor="curated-acceptance-criteria"
              className="block text-xs font-semibold text-foreground"
            >
              Acceptance criteria
            </label>
            <textarea
              id="curated-acceptance-criteria"
              rows={2}
              maxLength={10000}
              value={acceptanceCriteria}
              onChange={(e) => setAcceptanceCriteria(e.target.value)}
              disabled={isPending}
              placeholder="Expected tests, lint checks, or upstream maintainer expectations..."
              className="mt-1.5 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground"
            />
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
              {isEditing ? "Save Changes" : "Publish Curated Issue"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
