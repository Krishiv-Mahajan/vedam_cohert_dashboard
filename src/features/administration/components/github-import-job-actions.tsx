"use client";

import React, { useActionState, useTransition } from "react";

import { approveImportJob } from "../actions/approve-import-job";
import {
  executeGitHubImport,
  type ExecuteGitHubImportState,
} from "../actions/execute-github-import";

const INITIAL: ExecuteGitHubImportState = { status: "idle" };

/**
 * The two buttons a staged GitHub import needs: a second person's approval, then
 * the run. Both call the same commands every other import calls.
 */
export function GitHubImportJobActions({
  jobId,
  status,
  canApprove,
  canRun,
}: {
  jobId: string;
  status: string;
  canApprove: boolean;
  canRun: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    executeGitHubImport,
    INITIAL,
  );
  const [approving, startApproving] = useTransition();
  const [approvalMessage, setApprovalMessage] = React.useState<string | null>(
    null,
  );

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canApprove && status === "validated" && (
        <button
          type="button"
          disabled={approving}
          onClick={() =>
            startApproving(async () => {
              const result = await approveImportJob(jobId);
              setApprovalMessage(
                result.success
                  ? "Approved. Ready to run."
                  : (result.error ?? "Could not approve."),
              );
            })
          }
          className="inline-flex items-center rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
        >
          {approving ? "Approving..." : "Approve"}
        </button>
      )}

      {canRun && status === "approved" && (
        <form action={formAction}>
          <input type="hidden" name="jobId" value={jobId} />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Running..." : "Run import"}
          </button>
        </form>
      )}

      {(approvalMessage || (state.status !== "idle" && state.message)) && (
        <p
          role="status"
          className={
            (approvalMessage &&
              approvalMessage !== "Approved. Ready to run.") ||
            state.status === "error"
              ? "w-full text-xs text-rose-700"
              : "w-full text-xs text-emerald-700"
          }
        >
          {approvalMessage ?? state.message}
        </p>
      )}
    </div>
  );
}
