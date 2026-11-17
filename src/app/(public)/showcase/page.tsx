import React from "react";
import { Trophy } from "lucide-react";
import {
  getConsentedRecognition,
  getConsentedShowcaseItems,
} from "@/features/public-content/queries";
import {
  ShowcaseGrid,
  CohortSnapshotWidget,
} from "@/features/public-content/components";

export const metadata = {
  title: "Hall of Fame & Consented Showcase | Vedam Cohort",
  description:
    "Explore standout builders, verified milestone achievements, and public open source showcase artifacts with explicit item-level student consent.",
};

export default async function ShowcasePage() {
  const recognition = await getConsentedRecognition();
  const showcaseItems = await getConsentedShowcaseItems();

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-[#8A18FF]/[0.08] via-card to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-grid-pattern [mask-image:linear-gradient(to_bottom,white_40%,transparent)] opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-64 w-[600px] -translate-x-1/2 opacity-70 blur-3xl hero-glow"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="text-xs font-semibold tracking-wider text-primary uppercase">
              Hall of Fame & Consented Showcase
            </span>
            <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Verified Builders & Showcase Artifacts
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Celebrating verified student work with explicit item-level
              consent. Rankings are computed strictly from verified contribution
              XP net of reversals; personal contact details and private learning
              evaluations remain strictly confidential.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Prominent Centered Hall of Fame Box */}
          <div className="mb-12">
            <div className="relative overflow-hidden rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.08] via-card to-[#8A18FF]/[0.05] p-6 shadow-card sm:p-8">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 h-48 w-48 rounded-full bg-amber-500/10 blur-2xl"
              />
              <div className="flex flex-col gap-4 border-b border-border/60 pb-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex size-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-600 shadow-xs dark:text-amber-400">
                    <Trophy className="size-5.5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                        Hall of Fame
                      </h2>
                      <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        Opt-In Standouts
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                      {recognition.periodName
                        ? `Celebrating standout builders for ${recognition.periodName}`
                        : "Celebrating verified milestone achievements and standout cohort contributors"}
                    </p>
                  </div>
                </div>
                <div className="text-xs font-semibold text-muted-foreground">
                  Ranked by Verified Contribution XP
                </div>
              </div>

              {recognition.entries.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-amber-500/30 bg-card/60 p-8 text-center backdrop-blur-xs">
                  <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Trophy className="size-6" aria-hidden="true" />
                  </div>
                  <h3 className="font-heading text-sm font-bold text-foreground sm:text-base">
                    No Standouts Published Yet
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    Consented builders with verified milestone achievements and
                    pull request merges will appear here as the cohort
                    progresses.
                  </p>
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {recognition.entries.slice(0, 6).map((builder) => (
                    <div
                      key={builder.rank}
                      className="flex items-center justify-between rounded-xl border border-border/80 bg-card/90 p-4 shadow-xs backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/40 hover:shadow-card"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex size-7 items-center justify-center rounded-lg text-xs font-bold ${
                            builder.rank === 1
                              ? "bg-amber-500/20 text-amber-700 ring-1 ring-amber-500/40 dark:text-amber-300"
                              : builder.rank === 2
                                ? "bg-slate-300/30 text-slate-700 ring-1 ring-slate-400/40 dark:text-slate-300"
                                : builder.rank === 3
                                  ? "bg-amber-700/20 text-amber-800 ring-1 ring-amber-700/40 dark:text-amber-200"
                                  : "bg-muted text-muted-foreground"
                          }`}
                        >
                          #{builder.rank}
                        </span>
                        <span className="text-sm font-medium text-foreground">
                          {builder.displayName ?? "Anonymous Builder"}
                        </span>
                      </div>
                      <span className="font-mono text-sm font-bold text-[#8A18FF]">
                        {builder.xp.toLocaleString()} XP
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Lower Grid: Showcase Artifacts on Left + Leaderboard / Snapshot on Right */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left 8 cols: Consented Project / Artifact Showcase */}
            <div className="space-y-10 lg:col-span-8">
              <div>
                <div className="mb-6 flex items-center justify-between border-b border-border/60 pb-4">
                  <div>
                    <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
                      Consented Projects & Milestones
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Publicly showcased engineering artifacts, capstone
                      defenses, and open source PRs.
                    </p>
                  </div>
                  <span className="text-xs font-medium text-muted-foreground">
                    {showcaseItems.length}{" "}
                    {showcaseItems.length === 1 ? "Artifact" : "Artifacts"}
                  </span>
                </div>

                <ShowcaseGrid items={showcaseItems} />
              </div>

              {/* Full Leaderboard Table (if populated) */}
              <div className="pt-2">
                <div className="mb-6 flex items-center justify-between border-b border-border/60 pb-4">
                  <div>
                    <h2 className="font-heading text-xl font-bold tracking-tight text-foreground">
                      Recognition Leaderboard (Opt-In Only)
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Builders who have granted explicit public identity consent
                      for verified contribution XP.
                    </p>
                  </div>
                  {recognition.periodName && (
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
                      {recognition.periodName}
                    </span>
                  )}
                </div>

                {recognition.entries.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-card/40 p-6 py-6 text-center text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">
                      Recognition Period in Progress
                    </p>
                    <p className="mx-auto mt-1 max-w-md">
                      Rankings update automatically as contribution reviews are
                      verified and participants activate public recognition
                      consent.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-xl border border-border bg-card">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-muted/40 font-semibold text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Rank</th>
                          <th className="px-4 py-3">Builder</th>
                          <th className="px-4 py-3 text-right">Verified XP</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {recognition.entries.map((entry) => (
                          <tr key={entry.rank} className="hover:bg-muted/20">
                            <td className="px-4 py-3 font-mono font-bold">
                              #{entry.rank}
                            </td>
                            <td className="px-4 py-3 font-medium text-foreground">
                              {entry.displayName ?? "Anonymous Builder"}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-primary">
                              {entry.xp.toLocaleString()} XP
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Right 4 cols: Cohort Snapshot & Live Overview */}
            <aside className="space-y-6 lg:col-span-4">
              <CohortSnapshotWidget />
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}
