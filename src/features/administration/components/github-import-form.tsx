"use client";

import React, { useActionState } from "react";

import {
  createGitHubRepositoryImport,
  type GitHubImportState,
} from "../actions/create-github-repository-import";
import type { CohortOption } from "../queries/get-github-import-jobs";

const INITIAL: GitHubImportState = { status: "idle" };

/**
 * Stages a GitHub repository import.
 *
 * Only the cohort and the list are entered here. The repositories are read
 * through the App before anything is staged, so a name that does not resolve is
 * reported as a conflict rather than imported as a guess.
 */
export function GitHubImportForm({ cohorts }: { cohorts: CohortOption[] }) {
  const [state, formAction, pending] = useActionState(
    createGitHubRepositoryImport,
    INITIAL,
  );

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label
          htmlFor="cohortId"
          className="text-xs font-semibold text-foreground"
        >
          Cohort
        </label>
        <select
          id="cohortId"
          name="cohortId"
          required
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
        >
          <option value="">Choose a cohort</option>
          {cohorts.map((cohort) => (
            <option key={cohort.id} value={cohort.id}>
              {cohort.code} · {cohort.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="repositories"
          className="text-xs font-semibold text-foreground"
        >
          Repositories
        </label>
        <textarea
          id="repositories"
          name="repositories"
          required
          rows={6}
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 font-mono text-xs text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
          placeholder={"owner/repo\nhttps://github.com/owner/another-repo"}
        />
        <p className="mt-1 text-xs text-muted-foreground">
          One per line, or a column pasted straight from a sheet. Both
          <code className="mx-1 rounded bg-muted px-1">owner/repo</code>
          and links are accepted.
        </p>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Reading repositories..." : "Stage import"}
      </button>

      {state.status !== "idle" && state.message && (
        <p
          role="status"
          className={
            state.status === "error"
              ? "rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              : "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
          }
        >
          {state.message}
        </p>
      )}
    </form>
  );
}
