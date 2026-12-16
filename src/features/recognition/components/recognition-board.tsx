import React from "react";
import { Award, Info } from "lucide-react";
import {
  describeAudience,
  maskEntry,
  summariseOwnStanding,
  type LeaderboardEntry,
  type OwnStanding,
  type RecognitionPeriod,
} from "../types/recognition";

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function RecognitionBoard({
  period,
  entries,
  own,
}: {
  period: RecognitionPeriod;
  entries: LeaderboardEntry[];
  own: OwnStanding;
}) {
  return (
    <div className="space-y-6">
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
              named; everyone else is listed as a private member. Choosing
              whether to be named opens once the privacy policy for it is
              approved.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
