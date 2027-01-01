"use client";

import React, { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  assignClaimReviewer,
  recordEvidenceCheck,
  setClaimVerificationStatus,
  submitVerificationReview,
  type VerificationActionResult,
} from "../actions/verification";
import type { RubricCriterion } from "../queries/get-active-rubric";

export interface EligibleClaimReviewerOption {
  userId: string;
  displayName: string;
  isSenior: boolean;
  scopeType: string;
}

interface VerificationClaimActionsProps {
  claimId: string;
  assignmentId: string | null;
  rubric: RubricCriterion[];
  passThreshold: number | null;
  canScore: boolean;
  eligibleReviewers?: EligibleClaimReviewerOption[];
}

const EVIDENCE_TYPES = [
  "membership",
  "merge",
  "repository_eligibility",
  "authenticity",
  "duplicate",
  "attribution",
] as const;

const EVIDENCE_RESULTS = ["pass", "fail", "needs_evidence"] as const;

const VERIFIER_STATUSES = [
  "evidence_checks",
  "in_review",
  "needs_evidence",
  "held",
] as const;

const RECOMMENDATIONS = [
  "recommend_award",
  "recommend_decline",
  "needs_evidence",
] as const;

const TIERS = ["", "B1", "B2", "B3", "B4"] as const;

const inputClass =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";
const labelClass = "block text-xs font-medium text-foreground";

/**
 * The actions a verifier takes on one claim: record an evidence check, move the
 * claim's status with a member-facing reason, assign a reviewer, and submit the
 * caller's own review against the approved rubric.
 *
 * Every action reports what the database said, so a refusal from the command
 * (no grant, ineligible reviewer, scores outside the rubric) reaches the person
 * who tried it rather than being swallowed.
 */
export function VerificationClaimActions({
  claimId,
  assignmentId,
  rubric,
  passThreshold,
  canScore,
  eligibleReviewers = [],
}: VerificationClaimActionsProps) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<VerificationActionResult | null>(null);

  const [checkType, setCheckType] = useState<string>(EVIDENCE_TYPES[0]);
  const [checkResult, setCheckResult] = useState<string>(EVIDENCE_RESULTS[0]);
  const [checkNotes, setCheckNotes] = useState("");

  const [status, setStatus] = useState<string>(VERIFIER_STATUSES[0]);
  const [safeExplanation, setSafeExplanation] = useState("");
  const [internalNote, setInternalNote] = useState("");

  const [reviewerId, setReviewerId] = useState("");
  const [reviewKind, setReviewKind] = useState<string>("primary");

  const [scores, setScores] = useState<Record<string, string>>({});
  const [criterionReasons, setCriterionReasons] = useState<
    Record<string, string>
  >({});
  const [recommendation, setRecommendation] = useState<string>(
    RECOMMENDATIONS[0],
  );
  const [rationale, setRationale] = useState("");
  const [tier, setTier] = useState<string>("");
  const [criticalFailure, setCriticalFailure] = useState(false);
  const [criticalFailureNotes, setCriticalFailureNotes] = useState("");

  const run = (action: () => Promise<VerificationActionResult>) => {
    setResult(null);
    startTransition(async () => {
      setResult(await action());
    });
  };

  return (
    <div className="mt-4 space-y-4">
      {result && (
        <p
          role="status"
          className={`rounded-lg border px-3 py-2 text-xs ${
            result.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {result.message}
        </p>
      )}

      <section className="rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">
          Record an evidence check
        </h2>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            Check
            <select
              className={inputClass}
              value={checkType}
              onChange={(event) => setCheckType(event.target.value)}
            >
              {EVIDENCE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Result
            <select
              className={inputClass}
              value={checkResult}
              onChange={(event) => setCheckResult(event.target.value)}
            >
              {EVIDENCE_RESULTS.map((value) => (
                <option key={value} value={value}>
                  {value.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={`${labelClass} mt-3`}>
          Notes
          <textarea
            className={inputClass}
            rows={2}
            value={checkNotes}
            onChange={(event) => setCheckNotes(event.target.value)}
          />
        </label>
        <Button
          type="button"
          className="mt-3"
          disabled={pending}
          onClick={() =>
            run(() =>
              recordEvidenceCheck({
                claimId,
                checkType,
                result: checkResult,
                notes: checkNotes,
              }),
            )
          }
        >
          Record check
        </Button>
      </section>

      <section className="rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">
          Move the claim
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          The member reads the reason you write here, so keep it plain.
        </p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            New status
            <select
              className={inputClass}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              {VERIFIER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Internal note (staff only)
            <input
              className={inputClass}
              value={internalNote}
              onChange={(event) => setInternalNote(event.target.value)}
            />
          </label>
        </div>
        <label className={`${labelClass} mt-3`}>
          Reason the member will read
          <textarea
            className={inputClass}
            rows={2}
            value={safeExplanation}
            onChange={(event) => setSafeExplanation(event.target.value)}
          />
        </label>
        <Button
          type="button"
          className="mt-3"
          disabled={pending}
          onClick={() =>
            run(() =>
              setClaimVerificationStatus({
                claimId,
                status,
                safeExplanation,
                internalNote,
              }),
            )
          }
        >
          Update status
        </Button>
      </section>

      <section className="rounded-xl border border-border p-4">
        <h2 className="text-sm font-semibold text-foreground">
          Assign a reviewer
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose an eligible, unconflicted scorer for this claim (requires an
          active verification_lead grant).
        </p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {eligibleReviewers.length > 0 ? (
            <label className={labelClass}>
              Eligible scorer
              <select
                className={inputClass}
                value={reviewerId}
                onChange={(event) => setReviewerId(event.target.value)}
              >
                <option value="">Select a scorer...</option>
                {eligibleReviewers
                  .filter((r) => reviewKind !== "senior" || r.isSenior)
                  .map((r) => (
                    <option key={r.userId} value={r.userId}>
                      {r.displayName} ({r.scopeType}
                      {r.isSenior ? " · senior" : ""})
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <label className={labelClass}>
              Reviewer member id
              <input
                className={inputClass}
                placeholder="UUID (no eligible scorers listed for your scope)"
                value={reviewerId}
                onChange={(event) => setReviewerId(event.target.value)}
              />
            </label>
          )}
          <label className={labelClass}>
            Review kind
            <select
              className={inputClass}
              value={reviewKind}
              onChange={(event) => setReviewKind(event.target.value)}
            >
              <option value="primary">primary</option>
              <option value="independent">independent</option>
              <option value="senior">senior</option>
            </select>
          </label>
        </div>
        <Button
          type="button"
          className="mt-3"
          disabled={pending}
          onClick={() =>
            run(() => assignClaimReviewer({ claimId, reviewerId, reviewKind }))
          }
        >
          Assign reviewer
        </Button>
      </section>

      {canScore && assignmentId ? (
        <section className="rounded-xl border border-border p-4">
          <h2 className="text-sm font-semibold text-foreground">
            Submit your review
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Scores must sit within each criterion&apos;s maximum. The command
            refuses anything that does not cover the whole rubric.
          </p>
          <div className="mt-2 space-y-2">
            {rubric.map((criterion) => (
              <div key={criterion.key} className="grid gap-2 sm:grid-cols-3">
                <label className={labelClass}>
                  {criterion.key} (max {criterion.max})
                  <input
                    className={inputClass}
                    type="number"
                    min={0}
                    max={criterion.max}
                    value={scores[criterion.key] ?? ""}
                    onChange={(event) =>
                      setScores((prev) => ({
                        ...prev,
                        [criterion.key]: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className={`${labelClass} sm:col-span-2`}>
                  Criterion note (optional; defaults to rationale)
                  <input
                    className={inputClass}
                    type="text"
                    placeholder="Specific note for this criterion..."
                    value={criterionReasons[criterion.key] ?? ""}
                    onChange={(event) =>
                      setCriterionReasons((prev) => ({
                        ...prev,
                        [criterion.key]: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>
            ))}
          </div>
          {(() => {
            const totalScore = rubric.reduce((sum, c) => {
              const val = Number(scores[c.key]);
              return sum + (Number.isFinite(val) ? val : 0);
            }, 0);
            const maxScore = rubric.reduce((sum, c) => sum + c.max, 0);
            const threshold = passThreshold ?? 75;
            const meetsThreshold = totalScore >= threshold;

            return (
              <div
                className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                  meetsThreshold
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                <span className="font-semibold">
                  Total score: {totalScore} / {maxScore}
                </span>
                <span>
                  {meetsThreshold
                    ? `Meets ${threshold}-point pass threshold`
                    : `Below ${threshold}-point pass threshold`}
                </span>
              </div>
            );
          })()}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Recommendation
              <select
                className={inputClass}
                value={recommendation}
                onChange={(event) => {
                  const next = event.target.value;
                  setRecommendation(next);
                  if (next !== "recommend_award") {
                    setTier("");
                  }
                }}
              >
                {RECOMMENDATIONS.map((value) => (
                  <option key={value} value={value}>
                    {value.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {recommendation === "recommend_award"
                ? "Recommended tier * (required for award)"
                : "Recommended tier (only for award)"}
              <select
                className={inputClass}
                value={tier}
                disabled={recommendation !== "recommend_award"}
                onChange={(event) => setTier(event.target.value)}
              >
                {TIERS.map((value) => (
                  <option key={value} value={value}>
                    {value === "" ? "Select tier..." : value}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={`${labelClass} mt-3`}>
            Rationale *
            <textarea
              className={inputClass}
              rows={3}
              value={rationale}
              onChange={(event) => setRationale(event.target.value)}
            />
          </label>
          <label className="mt-3 flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={criticalFailure}
              onChange={(event) => setCriticalFailure(event.target.checked)}
            />
            This claim has a critical failure
          </label>
          {criticalFailure && (
            <label className={`${labelClass} mt-2`}>
              What failed
              <textarea
                className={inputClass}
                rows={2}
                value={criticalFailureNotes}
                onChange={(event) =>
                  setCriticalFailureNotes(event.target.value)
                }
              />
            </label>
          )}
          <Button
            type="button"
            className="mt-3"
            disabled={pending}
            onClick={() =>
              run(() =>
                submitVerificationReview({
                  claimId,
                  assignmentId,
                  scores: Object.fromEntries(
                    Object.entries(scores).map(([key, value]) => [
                      key,
                      {
                        score: Number(value),
                        reason:
                          (criterionReasons[key] ?? "").trim() ||
                          rationale.trim(),
                      },
                    ]),
                  ),
                  recommendation,
                  rationale,
                  recommendedTier: tier,
                  criticalFailure,
                  criticalFailureNotes,
                }),
              )
            }
          >
            Submit review
          </Button>
        </section>
      ) : (
        <section className="rounded-xl border border-dashed border-border p-4">
          <h2 className="text-sm font-semibold text-foreground">
            Submit your review
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {rubric.length === 0
              ? "No approved quality rubric is active yet, so rubric scoring is unavailable."
              : "You are not assigned as an active reviewer on this claim yet. Assign yourself above to enter the five-criterion rubric scores."}
          </p>
        </section>
      )}
    </div>
  );
}
