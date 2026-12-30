"use client";

import React, { useActionState, useState } from "react";

import { issueAward, type IssueAwardState } from "../actions/issue-award";

const INITIAL: IssueAwardState = { status: "idle" };
const TIERS = ["B1", "B2", "B3", "B4"] as const;

/**
 * Finalise a claim: decline it, or approve it and issue the award.
 *
 * The request id is generated once per form and sent with it, so a double submit
 * or a retried request resolves to the award that already exists rather than
 * issuing a second one.
 */
export function IssueAwardForm({
  claimId,
  b1Blocked = false,
}: {
  claimId: string;
  b1Blocked?: boolean;
}) {
  const [state, formAction, pending] = useActionState(issueAward, INITIAL);
  const [decision, setDecision] = useState<"approved" | "declined">("approved");
  const [requestId] = useState(() => crypto.randomUUID());

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="claimId" value={claimId} />
      <input type="hidden" name="requestId" value={requestId} />

      <div>
        <label
          htmlFor="decision"
          className="text-xs font-semibold text-foreground"
        >
          Decision
        </label>
        <select
          id="decision"
          name="decision"
          value={decision}
          onChange={(event) =>
            setDecision(
              event.target.value === "declined" ? "declined" : "approved",
            )
          }
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
        >
          <option value="approved">Approve and issue the award</option>
          <option value="declined">Decline the claim</option>
        </select>
      </div>

      {decision === "approved" && (
        <div>
          <label
            htmlFor="tier"
            className="text-xs font-semibold text-foreground"
          >
            Tier
          </label>
          <select
            id="tier"
            name="tier"
            defaultValue="B2"
            className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
          >
            {TIERS.map((tier) => (
              <option
                key={tier}
                value={tier}
                disabled={tier === "B1" && b1Blocked}
              >
                {tier}
                {tier === "B1" && b1Blocked
                  ? " (blocked — D01 unresolved)"
                  : ""}
              </option>
            ))}
          </select>
          {b1Blocked && (
            <p className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Tier B1 is blocked until policy decision D01 is resolved.
            </p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            The award splits equally across the verified authors of the pull
            request.
          </p>
        </div>
      )}

      <div>
        <label
          htmlFor="rationale"
          className="text-xs font-semibold text-foreground"
        >
          Internal rationale
        </label>
        <textarea
          id="rationale"
          name="rationale"
          required
          rows={3}
          maxLength={20000}
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Staff only. Recorded on the decision, never shown to the member.
        </p>
      </div>

      <div>
        <label
          htmlFor="safeExplanation"
          className="text-xs font-semibold text-foreground"
        >
          What the member is told
        </label>
        <textarea
          id="safeExplanation"
          name="safeExplanation"
          required
          rows={2}
          maxLength={2000}
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending
          ? "Recording..."
          : decision === "approved"
            ? "Approve and issue award"
            : "Decline claim"}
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
