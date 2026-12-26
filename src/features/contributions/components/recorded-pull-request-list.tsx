import React from "react";
import { ExternalLink, GitPullRequest } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  describeClaimStatus,
  describePullRequestState,
  getClaimStatusTone,
  type ClaimStatusTone,
} from "../types/claims";
import type { RecordedPullRequest } from "../types/recorded-pull-requests";
import { FileClaimButton } from "./file-claim-button";

const TONE_CLASSES: Record<ClaimStatusTone, string> = {
  neutral: "border-border bg-secondary/60 text-secondary-foreground",
  progress: "border-sky-200 bg-sky-50 text-sky-900",
  positive: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  negative: "border-rose-200 bg-rose-50 text-rose-900",
};

function formatDate(value: string | null): string {
  if (!value) {
    return "";
  }
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return value;
  }
  return new Date(parsed).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * The pull requests this member has recorded, whether or not a claim was filed
 * for each one. Recording is the step that writes the pull request; a claim is
 * filed afterwards, so a member can hold recorded pull requests with no claim.
 */
export function RecordedPullRequestList({
  pullRequests,
}: {
  pullRequests: RecordedPullRequest[];
}) {
  return (
    <ul className="space-y-4">
      {pullRequests.map((pullRequest) => (
        <li
          key={pullRequest.id}
          className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <GitPullRequest className="size-3.5" aria-hidden="true" />
                <span>
                  {pullRequest.repositoryName} · #{pullRequest.number} ·{" "}
                  {describePullRequestState(pullRequest.state)}
                </span>
              </p>

              <h3 className="mt-1 text-base font-semibold break-words text-foreground">
                {pullRequest.title}
              </h3>

              {pullRequest.mergedAt ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Merged {formatDate(pullRequest.mergedAt)}
                </p>
              ) : null}

              {!pullRequest.claimStatus ? (
                <p
                  className={cn(
                    "mt-2 text-xs",
                    pullRequest.eligibilityPreview.expectedAward === "zero"
                      ? "font-medium text-amber-800"
                      : "text-emerald-800",
                  )}
                >
                  {pullRequest.eligibilityPreview.expectedAward === "zero"
                    ? "Expected award: 0 XP / 0 VC — "
                    : ""}
                  {pullRequest.eligibilityPreview.reason}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col items-end gap-2">
              {pullRequest.claimStatus ? (
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                    TONE_CLASSES[getClaimStatusTone(pullRequest.claimStatus)],
                  )}
                >
                  Claim {describeClaimStatus(pullRequest.claimStatus)}
                </span>
              ) : (
                <span className="rounded-full border border-border bg-secondary/60 px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
                  No claim filed
                </span>
              )}

              {!pullRequest.claimStatus ? (
                <FileClaimButton
                  pullRequestId={pullRequest.id}
                  repositoryName={pullRequest.repositoryName}
                  pullRequestNumber={pullRequest.number}
                  pullRequestState={pullRequest.state}
                  eligibilityPreview={pullRequest.eligibilityPreview}
                />
              ) : null}

              <a
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                href={pullRequest.htmlUrl}
                rel="noreferrer"
                target="_blank"
              >
                Open on GitHub
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
