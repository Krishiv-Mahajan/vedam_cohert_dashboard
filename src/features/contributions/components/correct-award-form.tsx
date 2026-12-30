"use client";

import React, { useActionState } from "react";

import { correctAward, type CorrectAwardState } from "../actions/correct-award";

const INITIAL: CorrectAwardState = { status: "idle" };
const TIERS = ["B1", "B2", "B3", "B4"] as const;

/**
 * Corrects an issued award by appending reversal entries and a re-credit.
 *
 * The tier is required and defaults to the award's current tier, so the ordinary
 * "the figure was wrong, not the tier" correction keeps the member's balance and
 * still leaves a linked reversal behind.
 */
export function CorrectAwardForm({
  awardId,
  currentTier,
  b1Blocked = false,
}: {
  awardId: string;
  currentTier: string;
  b1Blocked?: boolean;
}) {
  const [state, formAction, pending] = useActionState(correctAward, INITIAL);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="awardId" value={awardId} />

      <div>
        <label
          htmlFor="reason"
          className="text-xs font-semibold text-foreground"
        >
          Reason for the correction
        </label>
        <textarea
          id="reason"
          name="reason"
          required
          rows={3}
          maxLength={5000}
          className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="newTier"
            className="text-xs font-semibold text-foreground"
          >
            Tier to re-credit at
          </label>
          <select
            id="newTier"
            required
            name="newTier"
            defaultValue={currentTier}
            className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
          >
            <option value="">
              Keep the current tier (re-credits at the same tier)
            </option>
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
        </div>

        <div>
          <label
            htmlFor="appealDecisionId"
            className="text-xs font-semibold text-foreground"
          >
            Appeal decision (optional)
          </label>
          <input
            id="appealDecisionId"
            name="appealDecisionId"
            type="text"
            className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
            placeholder="Changed appeal decision id"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Recording..." : "Record correction"}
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
