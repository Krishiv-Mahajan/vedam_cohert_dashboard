import React from "react";
import { ExternalLink, GitPullRequest } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  describePullRequestState,
  type ClaimStatusTone,
  type MyClaim,
} from "../types/claims";

const TONE_CLASSES: Record<ClaimStatusTone, string> = {
  neutral: "border-border bg-secondary/60 text-secondary-foreground",
  progress: "border-sky-200 bg-sky-50 text-sky-900",
  positive: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  negative: "border-rose-200 bg-rose-50 text-rose-900",
};

function formatDate(value: string | null): string {
  if (!value) {
    return "Not submitted yet";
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

export function ContributionList({ claims }: { claims: MyClaim[] }) {
  return (
    <ul className="space-y-4">
      {claims.map((claim) => (
        <li
          key={claim.id}
          className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <GitPullRequest className="size-3.5" aria-hidden="true" />
                {claim.pullRequest ? (
                  <span>
                    Pull request #{claim.pullRequest.number}
                    {claim.pullRequest.state === "merged" ? "" : " · "}
                    {claim.pullRequest.state === "merged"
                      ? ""
                      : describePullRequestState(claim.pullRequest.state)}
                  </span>
                ) : claim.pullRequestUnavailable ? (
                  <span>
                    Pull request details are not visible to your account
                  </span>
                ) : (
                  <span>Pull request not recorded</span>
                )}
              </p>

              <h2 className="mt-1 text-base font-semibold break-words text-foreground">
                {claim.pullRequest?.title ??
                  claim.issueTitle ??
                  "Contribution claim"}
              </h2>

              <p className="mt-1 text-xs text-muted-foreground">
                Submitted {formatDate(claim.submittedAt)}
                {claim.issueTitle && claim.pullRequest ? (
                  <>
                    {" · "}
                    {claim.issueUrl ? (
                      <a
                        className="underline underline-offset-2 hover:text-foreground"
                        href={claim.issueUrl}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {claim.issueTitle}
                      </a>
                    ) : (
                      claim.issueTitle
                    )}
                  </>
                ) : null}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2">
              <span
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  TONE_CLASSES[claim.statusTone],
                )}
              >
                {claim.statusLabel}
              </span>
              {claim.pullRequest?.htmlUrl ? (
                <a
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  href={claim.pullRequest.htmlUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  Open on GitHub
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          </div>

          {claim.explanation ? (
            <p className="mt-3 rounded-lg bg-secondary/50 px-3 py-2 text-sm text-secondary-foreground">
              {claim.explanation}
            </p>
          ) : null}

          {claim.submittedIssueUrl ||
          claim.issueContextSummary ||
          claim.testNotes ||
          claim.attributionNotes ? (
            <dl className="mt-3 space-y-2 rounded-lg border border-border/80 bg-muted/30 p-3 text-xs">
              {claim.submittedIssueUrl ? (
                <div>
                  <dt className="font-semibold text-muted-foreground">
                    Linked issue
                  </dt>
                  <dd className="mt-0.5">
                    <a
                      className="break-all text-primary underline underline-offset-2 hover:opacity-80"
                      href={claim.submittedIssueUrl}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {claim.submittedIssueUrl}
                    </a>
                  </dd>
                </div>
              ) : null}
              {claim.issueContextSummary ? (
                <div>
                  <dt className="font-semibold text-muted-foreground">
                    Summary &amp; issue context
                  </dt>
                  <dd className="mt-0.5 break-words whitespace-pre-wrap text-foreground">
                    {claim.issueContextSummary}
                  </dd>
                </div>
              ) : null}
              {claim.testNotes ? (
                <div>
                  <dt className="font-semibold text-muted-foreground">
                    Verification &amp; test notes
                  </dt>
                  <dd className="mt-0.5 break-words whitespace-pre-wrap text-foreground">
                    {claim.testNotes}
                  </dd>
                </div>
              ) : null}
              {claim.attributionNotes ? (
                <div>
                  <dt className="font-semibold text-muted-foreground">
                    Co-author / attribution notes
                  </dt>
                  <dd className="mt-0.5 break-words whitespace-pre-wrap text-foreground">
                    {claim.attributionNotes}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {claim.timeline.length > 0 ? (
            <details className="group mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground">
                Status history ({claim.timeline.length})
              </summary>
              <ol className="mt-2 space-y-2 border-l border-border pl-3">
                {claim.timeline.map((entry) => (
                  <li key={entry.id} className="text-xs">
                    <span className="font-semibold text-foreground">
                      {entry.label}
                    </span>
                    <span className="text-muted-foreground">
                      {" · "}
                      {formatDate(entry.createdAt)}
                    </span>
                    {entry.explanation ? (
                      <p className="mt-0.5 text-muted-foreground">
                        {entry.explanation}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
