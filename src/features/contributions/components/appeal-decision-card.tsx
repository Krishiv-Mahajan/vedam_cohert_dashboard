"use client";

import React, { useActionState } from "react";

import { submitAppeal, type SubmitAppealState } from "../actions/submit-appeal";
import type { MyClaimDecision } from "../queries/get-my-claim-decisions";

const INITIAL: SubmitAppealState = { status: "idle" };

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  acknowledged: "Acknowledged",
  under_review: "Under review",
  upheld: "Upheld",
  changed: "Changed",
  withdrawn: "Withdrawn",
};

/**
 * One decision, with the appeal form when the window is still open.
 *
 * The deadline shown is the one the command computed from the policy, so the
 * member sees the same date the command enforces.
 */
export function AppealDecisionCard({
  decision,
}: {
  decision: MyClaimDecision;
}) {
  const [state, formAction, pending] = useActionState(submitAppeal, INITIAL);
  const deadline = decision.filingDeadline
    ? new Date(decision.filingDeadline).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Decision ·{" "}
            {decision.decision === "approved" ? "Approved" : "Declined"}
            {decision.tier ? ` · ${decision.tier}` : ""}
          </p>
          <p className="mt-1 text-sm text-foreground">
            {decision.safeExplanation}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Decided {new Date(decision.decidedAt).toLocaleDateString()}
            {deadline && decision.canAppeal ? ` · appeal by ${deadline}` : ""}
          </p>
        </div>

        {decision.appealStatus && (
          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
            Appeal{" "}
            {STATUS_LABELS[decision.appealStatus] ?? decision.appealStatus}
          </span>
        )}
      </div>

      {decision.appealStatus ? (
        <p className="mt-3 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          Your appeal is with the panel. You will see the outcome here.
        </p>
      ) : decision.canAppeal ? (
        <form action={formAction} className="mt-4 space-y-3">
          <input type="hidden" name="decisionId" value={decision.decisionId} />
          <div>
            <label
              htmlFor={`grounds-${decision.decisionId}`}
              className="text-xs font-semibold text-foreground"
            >
              Why should this decision be looked at again?
            </label>
            <textarea
              id={`grounds-${decision.decisionId}`}
              name="grounds"
              required
              rows={4}
              maxLength={20000}
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
              placeholder="Point at what was missed: the review, the tier, or the evidence."
            />
          </div>
          <div>
            <label
              htmlFor={`evidence-${decision.decisionId}`}
              className="text-xs font-semibold text-foreground"
            >
              Anything else the panel should read (optional)
            </label>
            <textarea
              id={`evidence-${decision.decisionId}`}
              name="additionalEvidence"
              rows={2}
              maxLength={20000}
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
              placeholder="Links or context, if you have any."
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Filing..." : "File appeal"}
          </button>
        </form>
      ) : (
        <p className="mt-3 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          {deadline
            ? `The window for appealing this decision closed on ${deadline}.`
            : "Appeals are not open yet: the programme has not set a filing window."}
        </p>
      )}

      {state.status !== "idle" && state.message && (
        <p
          role="status"
          className={
            state.status === "submitted"
              ? "mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              : "mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          }
        >
          {state.message}
        </p>
      )}
    </div>
  );
}
