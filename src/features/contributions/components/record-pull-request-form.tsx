"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  formatQuotaResetTimeIst,
  formatRetryDuration,
} from "../integrations/github/shared-quota";
import {
  describePullRequestIngestOutcome,
  type PullRequestIngestResponse,
} from "../types/pull-requests";

/**
 * Records one pull request against the signed-in member's contributions.
 *
 * The form only carries a URL: everything that decides whether the PR counts is
 * the server's job, and every failure comes back as a sentence to show as it is.
 *
 * Which of those answers the member sees is decided once, by
 * `describePullRequestIngestOutcome`: an already-recorded repeat wins over the
 * hourly limit, because the record exists and nothing was spent or refused.
 */
export function RecordPullRequestForm() {
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<PullRequestIngestResponse | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setResult(null);

    try {
      const response = await fetch("/api/integrations/github/pull-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as PullRequestIngestResponse | null;

      const retryHeader = response.headers.get("Retry-After");
      const headerRetrySeconds =
        retryHeader !== null && /^\d+$/.test(retryHeader.trim())
          ? Number(retryHeader.trim())
          : undefined;

      setResult(
        payload
          ? {
              ...payload,
              retryAfterSeconds:
                payload.retryAfterSeconds ?? headerRetrySeconds,
            }
          : {
              ok: false,
              message:
                "Could not record that pull request. Try again in a moment.",
            },
      );
    } catch {
      setResult({
        ok: false,
        message: "Could not reach the server. Try again in a moment.",
      });
    } finally {
      setPending(false);
    }
  }

  const outcome = result ? describePullRequestIngestOutcome(result) : null;

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <h2 className="font-heading text-base font-semibold text-foreground">
        Record a pull request
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Paste the URL of a merged pull request you authored. It is checked
        against GitHub, then tracked here until a reviewer verifies it.
      </p>

      <div className="mt-3 rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
        <p className="font-semibold text-foreground">
          Eligibility &amp; award rules
        </p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>Private repositories cannot be recorded as PR evidence.</li>
          <li>
            Only PRs merged on or after a repository&apos;s Verified effective
            start timestamp can earn XP/VC. PRs merged earlier (or in
            practice/listed repos) have an expected award of{" "}
            <strong className="text-foreground">0 XP / 0 VC</strong>.
          </li>
        </ul>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-4 flex flex-col gap-3 sm:flex-row"
      >
        <label htmlFor="pull-request-url" className="sr-only">
          GitHub pull request URL
        </label>
        <input
          id="pull-request-url"
          name="url"
          type="url"
          required
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://github.com/owner/repo/pull/123"
          className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending || url.trim().length === 0}
          className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Recording..." : "Record pull request"}
        </button>
      </form>

      {result && outcome && (
        <div
          role="status"
          className={
            outcome === "recorded" || outcome === "already_recorded"
              ? "mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              : "mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          }
        >
          {outcome === "already_recorded" ? (
            <p>
              Pull request #{result.number}
              {result.title ? `: ${result.title}` : ""}
              {result.state ? ` (${result.state})` : ""} is already recorded.
              {result.linkedIssue
                ? ` Linked to issue #${result.linkedIssue.number}.`
                : ""}{" "}
              <Link
                href={
                  result.pullRequestId
                    ? `/app/contributions#pr-${result.pullRequestId}`
                    : "/app/contributions"
                }
                className="font-semibold underline"
              >
                View existing record
              </Link>
              {result.htmlUrl && (
                <>
                  {" · "}
                  <a
                    href={result.htmlUrl}
                    className="font-semibold underline"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open on GitHub
                  </a>
                </>
              )}
            </p>
          ) : outcome === "recorded" ? (
            <p>
              Recorded pull request #{result.number}
              {result.title ? `: ${result.title}` : ""}
              {result.state ? ` (${result.state})` : ""}.
              {result.linkedIssue
                ? ` Linked to issue #${result.linkedIssue.number}.`
                : ""}{" "}
              {result.htmlUrl && (
                <a
                  href={result.htmlUrl}
                  className="font-semibold underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  Open on GitHub
                </a>
              )}
            </p>
          ) : outcome === "rate_limited" ? (
            <div>
              <p className="font-semibold">Hourly pull request limit reached</p>
              <p className="mt-1">
                {result.remaining !== undefined && result.limit !== undefined
                  ? `${result.remaining} of ${result.limit} remaining this hour. `
                  : result.remaining !== undefined
                    ? `${result.remaining} remaining this hour. `
                    : ""}
                {result.resetAt && result.retryAfterSeconds !== undefined
                  ? `Try again at ${formatQuotaResetTimeIst(result.resetAt)} (in ${formatRetryDuration(result.retryAfterSeconds)}).`
                  : result.resetAt
                    ? `Try again at ${formatQuotaResetTimeIst(result.resetAt)}.`
                    : result.retryAfterSeconds !== undefined
                      ? `Try again in ${formatRetryDuration(result.retryAfterSeconds)}.`
                      : null}
              </p>
            </div>
          ) : (
            <p>{result.message ?? "Could not record that pull request."}</p>
          )}
        </div>
      )}
    </div>
  );
}
