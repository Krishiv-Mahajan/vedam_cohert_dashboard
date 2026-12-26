import React from "react";
import Link from "next/link";
import { Award, EyeOff, Info, ShieldCheck } from "lucide-react";
import {
  approveRecognitionPeriodAction,
  draftRecognitionPeriodAction,
  publishRecognitionPeriodAction,
  updateRecognitionConsentAction,
  withdrawRecognitionPeriodAction,
} from "../actions/manage-recognition";
import {
  AUDIENCE_LABELS,
  PERIOD_STATUS_LABELS,
  canApprovePeriod,
  canPublishPeriod,
  describeAudience,
  maskEntry,
  summariseOwnStanding,
  type CohortOption,
  type LeaderboardEntry,
  type ManagedRecognitionPeriod,
  type OwnStanding,
  type RecognitionAudience,
  type RecognitionConsentState,
  type RecognitionPeriod,
} from "../types/recognition";

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const fieldClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground";

export function RecognitionConsentCard({
  consent,
}: {
  consent: RecognitionConsentState;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-base font-semibold text-foreground">
              Public recognition identity
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                consent.publicIdentityConsent
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {consent.publicIdentityConsent
                ? "Named with consent"
                : "Opted out (private member)"}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {consent.publicIdentityConsent
              ? "Your display name may appear next to your verified XP on published recognition boards. Opting out hides your name immediately."
              : "Your name is hidden on recognition boards — you appear only as a private member. You can opt in once the consent policy is active."}
          </p>
          {!consent.publicIdentityConsent && !consent.policyAvailable ? (
            <p className="mt-2 text-xs text-amber-800">
              {consent.policyReason}
            </p>
          ) : null}
        </div>

        <form action={updateRecognitionConsentAction}>
          <input
            name="consent"
            type="hidden"
            value={consent.publicIdentityConsent ? "false" : "true"}
          />
          {consent.publicIdentityConsent ? (
            <button
              className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-background px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5"
              type="submit"
            >
              <EyeOff className="size-3.5" aria-hidden="true" />
              Opt out of public identity
            </button>
          ) : (
            <button
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
              disabled={!consent.policyAvailable}
              type="submit"
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Opt in to public name
            </button>
          )}
        </form>
      </div>
    </section>
  );
}

export function RecognitionPeriodManager({
  periods,
  cohorts,
  currentUserId,
}: {
  periods: ManagedRecognitionPeriod[];
  cohorts: CohortOption[];
  currentUserId: string | null;
}) {
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="font-heading text-base font-semibold text-foreground">
          Manage recognition periods
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Draft a recognition period, have a different publisher or governance
          reviewer approve it, then publish it.
        </p>
      </div>

      <form
        action={draftRecognitionPeriodAction}
        className="grid gap-3 rounded-lg border border-border bg-background/60 p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="sm:col-span-2 lg:col-span-1">
          <label
            className="text-[11px] font-medium text-muted-foreground"
            htmlFor="period-name"
          >
            Period name
          </label>
          <input
            className={`mt-1 ${fieldClass}`}
            id="period-name"
            maxLength={200}
            name="name"
            placeholder="Winter 2026"
            required
          />
        </div>
        <div>
          <label
            className="text-[11px] font-medium text-muted-foreground"
            htmlFor="period-audience"
          >
            Audience
          </label>
          <select
            className={`mt-1 ${fieldClass}`}
            defaultValue="cohort"
            id="period-audience"
            name="audience"
          >
            {(
              Object.entries(AUDIENCE_LABELS) as Array<
                [RecognitionAudience, string]
              >
            ).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            className="text-[11px] font-medium text-muted-foreground"
            htmlFor="period-cohort"
          >
            Cohort (optional)
          </label>
          <select
            className={`mt-1 ${fieldClass}`}
            defaultValue=""
            id="period-cohort"
            name="cohortId"
          >
            <option value="">All cohorts</option>
            {cohorts.map((cohort) => (
              <option key={cohort.id} value={cohort.id}>
                {cohort.code}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            className="text-[11px] font-medium text-muted-foreground"
            htmlFor="period-starts-at"
          >
            Starts
          </label>
          <input
            className={`mt-1 ${fieldClass}`}
            id="period-starts-at"
            name="startsAt"
            required
            type="date"
          />
        </div>
        <div>
          <label
            className="text-[11px] font-medium text-muted-foreground"
            htmlFor="period-ends-at"
          >
            Ends
          </label>
          <input
            className={`mt-1 ${fieldClass}`}
            id="period-ends-at"
            name="endsAt"
            required
            type="date"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-5">
          <button
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
            type="submit"
          >
            Draft period
          </button>
        </div>
      </form>

      {periods.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No recognition periods drafted yet.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {periods.map((period) => (
            <li
              key={period.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
            >
              <div>
                <p className="font-semibold text-foreground">{period.name}</p>
                <p className="text-muted-foreground">
                  {describeAudience(period.audience)} ·{" "}
                  {formatDate(period.startsAt)} to {formatDate(period.endsAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                  {PERIOD_STATUS_LABELS[period.status]}
                </span>
                {canApprovePeriod(period, currentUserId) ? (
                  <form action={approveRecognitionPeriodAction}>
                    <input name="periodId" type="hidden" value={period.id} />
                    <button
                      className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-muted"
                      type="submit"
                    >
                      Approve
                    </button>
                  </form>
                ) : period.status === "draft" ? (
                  <span className="text-[11px] text-muted-foreground">
                    Awaiting another reviewer
                  </span>
                ) : null}
                {canPublishPeriod(period) ? (
                  <form action={publishRecognitionPeriodAction}>
                    <input name="periodId" type="hidden" value={period.id} />
                    <button
                      className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground"
                      type="submit"
                    >
                      Publish
                    </button>
                  </form>
                ) : null}
                {period.status !== "withdrawn" ? (
                  <form action={withdrawRecognitionPeriodAction}>
                    <input name="periodId" type="hidden" value={period.id} />
                    <button
                      className="rounded-md border border-destructive/40 px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/5"
                      type="submit"
                    >
                      Withdraw
                    </button>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RecognitionBoard({
  periods,
  period,
  entries,
  own,
}: {
  periods: RecognitionPeriod[];
  period: RecognitionPeriod;
  entries: LeaderboardEntry[];
  own: OwnStanding;
}) {
  return (
    <div className="space-y-6">
      {periods.length > 1 ? (
        <nav
          aria-label="Published recognition periods"
          className="flex flex-wrap gap-2"
        >
          {periods.map((item) => (
            <Link
              key={item.id}
              href={`/app/recognition?period=${encodeURIComponent(item.id)}`}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                item.id === period.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
            >
              {item.name} · {describeAudience(item.audience)}
            </Link>
          ))}
        </nav>
      ) : null}

      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-semibold text-foreground">
              {period.name}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {describeAudience(period.audience)} ·{" "}
              {formatDate(period.startsAt)} to {formatDate(period.endsAt)}
            </p>
          </div>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
            Published
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border px-3 py-2">
            <p className="text-[11px] font-medium text-muted-foreground">
              Your verified XP
            </p>
            <p className="mt-0.5 font-heading text-lg font-bold text-foreground">
              {own.xp}
            </p>
          </div>
          <div className="rounded-lg border border-border px-3 py-2">
            <p className="text-[11px] font-medium text-muted-foreground">
              Your rank
            </p>
            <p className="mt-0.5 font-heading text-lg font-bold text-foreground">
              {own.rank === null ? "—" : `#${own.rank}`}
            </p>
          </div>
          <div className="rounded-lg border border-border px-3 py-2">
            <p className="text-[11px] font-medium text-muted-foreground">
              Contributions counted
            </p>
            <p className="mt-0.5 font-heading text-lg font-bold text-foreground">
              {own.contributions.length}
            </p>
          </div>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          {summariseOwnStanding(own)}
        </p>
      </section>

      <section>
        <h2 className="font-heading text-base font-semibold text-foreground">
          Board
        </h2>
        {entries.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            Nobody has verified contribution XP inside this period yet.
          </p>
        ) : (
          <ol className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {entries.map((entry, index) => (
              <li
                key={`${entry.rank}-${index}`}
                className="flex items-center justify-between gap-3 px-4 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 text-right text-xs font-semibold text-muted-foreground">
                    {entry.rank}
                  </span>
                  <span className="truncate text-sm text-foreground">
                    {maskEntry(entry)}
                  </span>
                </div>
                <span className="text-sm font-semibold text-foreground">
                  {entry.xp} XP
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section>
        <h2 className="font-heading text-base font-semibold text-foreground">
          Your counted contributions
        </h2>
        {own.contributions.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            No verified contribution inside this period yet. Verified work
            appears here once its award is issued.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {own.contributions.map((contribution) => (
              <li
                key={contribution.awardId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <Award className="size-3.5 text-primary" aria-hidden="true" />
                  <span className="text-sm text-foreground">
                    Verified contribution, tier {contribution.tier}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span>{formatDate(contribution.issuedAt)}</span>
                  <span className="font-semibold text-foreground">
                    +{contribution.xp} XP
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-secondary/40 p-4">
        <div className="flex items-start gap-2">
          <Info
            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              Rank uses verified contribution XP only. Spending VC, stars,
              followers and attendance never change it, and a reversed award
              drops out of the totals.
            </p>
            <p>
              A member appears by name only where they have consented to be
              named; everyone else is listed as a private member. You can opt
              out at any time using the control above.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
