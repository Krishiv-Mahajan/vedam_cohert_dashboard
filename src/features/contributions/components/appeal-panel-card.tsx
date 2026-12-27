"use client";

import React, { useActionState, useState } from "react";

import { decideAppeal, type DecideAppealState } from "../actions/decide-appeal";
import type { PanelAppeal } from "../queries/get-my-panel-appeals";
import {
  APPEAL_CORRECTION_TIERS,
  APPEAL_REVOKE_AWARD_VALUE,
} from "../utils/appeal-decision";

const INITIAL: DecideAppealState = { status: "idle" };

const OPEN_STATUSES = new Set(["acknowledged", "under_review"]);

/** One appeal, with the panelist's decision form while it is open. */
export function AppealPanelCard({ appeal }: { appeal: PanelAppeal }) {
  const [state, formAction, pending] = useActionState(decideAppeal, INITIAL);
  const [outcome, setOutcome] = useState<"upheld" | "changed">("upheld");
  const canDecide = OPEN_STATUSES.has(appeal.status) && !appeal.decidedOutcome;

  return (
    <article className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Appeal · {appeal.status.replace("_", " ")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Filed{" "}
            {appeal.submittedAt
              ? new Date(appeal.submittedAt).toLocaleDateString()
              : "not yet submitted"}
          </p>
          {appeal.award && (
            <p className="mt-1 text-xs font-medium text-foreground">
              Issued award: {appeal.award.tier} · {appeal.award.totalXp} XP /{" "}
              {appeal.award.totalVc} VC
            </p>
          )}
        </div>
        {appeal.decidedOutcome && (
          <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
            Decided: {appeal.decidedOutcome}
          </span>
        )}
      </div>

      {appeal.decidedOutcome && appeal.hasAppliedCorrection && (
        <p className="mt-3 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-secondary-foreground">
          {appeal.appliedCorrectionTier
            ? `Award correction recorded: re-credited at ${appeal.appliedCorrectionTier}.`
            : "Award reversed with no re-credit."}
        </p>
      )}

      <div className="mt-3 rounded-lg border border-border bg-muted/40 p-3">
        <p className="text-xs font-semibold text-foreground">Grounds</p>
        <p className="mt-1 text-sm whitespace-pre-line text-foreground">
          {appeal.grounds}
        </p>
        {appeal.additionalEvidence && (
          <>
            <p className="mt-3 text-xs font-semibold text-foreground">
              Additional evidence
            </p>
            <p className="mt-1 text-sm whitespace-pre-line text-foreground">
              {appeal.additionalEvidence}
            </p>
          </>
        )}
      </div>

      {canDecide && (
        <form action={formAction} className="mt-4 space-y-3">
          <input type="hidden" name="appealId" value={appeal.appealId} />
          <input
            type="hidden"
            name="hasExistingAward"
            value={appeal.award ? "true" : "false"}
          />
          <div>
            <label
              htmlFor={`outcome-${appeal.appealId}`}
              className="text-xs font-semibold text-foreground"
            >
              Outcome
            </label>
            <select
              id={`outcome-${appeal.appealId}`}
              name="outcome"
              required
              value={outcome}
              onChange={(event) =>
                setOutcome(
                  event.target.value === "changed" ? "changed" : "upheld",
                )
              }
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
            >
              <option value="upheld">Upheld, the decision stands</option>
              <option value="changed">Changed, the decision is replaced</option>
            </select>
          </div>
          {outcome === "changed" &&
            (appeal.award ? (
              <div>
                <label
                  htmlFor={`award-correction-${appeal.appealId}`}
                  className="text-xs font-semibold text-foreground"
                >
                  Award correction
                </label>
                <select
                  id={`award-correction-${appeal.appealId}`}
                  name="awardCorrection"
                  required
                  defaultValue=""
                  className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
                >
                  <option value="" disabled>
                    Choose the award correction
                  </option>
                  {APPEAL_CORRECTION_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      Re-credit at {tier}
                    </option>
                  ))}
                  <option value={APPEAL_REVOKE_AWARD_VALUE}>
                    Reverse award without re-crediting (0 XP / 0 VC)
                  </option>
                </select>
                <p className="mt-1 text-xs text-muted-foreground">
                  Recording a changed decision posts the linked reversal and
                  re-credit in the same transaction.
                </p>
              </div>
            ) : (
              <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                No award has been issued on this claim yet.
              </p>
            ))}
          <div>
            <label
              htmlFor={`reason-${appeal.appealId}`}
              className="text-xs font-semibold text-foreground"
            >
              Reason
            </label>
            <textarea
              id={`reason-${appeal.appealId}`}
              name="reason"
              required
              rows={3}
              maxLength={20000}
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor={`remedy-${appeal.appealId}`}
              className="text-xs font-semibold text-foreground"
            >
              Remedy summary (required when changed)
            </label>
            <textarea
              id={`remedy-${appeal.appealId}`}
              name="remedySummary"
              rows={2}
              maxLength={20000}
              className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground focus:border-ring focus:ring-2 focus:ring-ring/30 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "Recording..." : "Record decision"}
          </button>
        </form>
      )}

      {state.status !== "idle" && state.message && (
        <p
          role="status"
          className={
            state.status === "decided"
              ? "mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
              : "mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          }
        >
          {state.message}
        </p>
      )}
    </article>
  );
}
