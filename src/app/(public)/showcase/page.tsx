import React from "react";
import {
  getConsentedRecognition,
  getConsentedShowcaseItems,
} from "@/features/public-content/queries";
import {
  ShowcaseGrid,
  HallOfFameWidget,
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

      {/* Main Grid: Showcase Artifacts on Left + Leaderboard / Hall of Fame on Right */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left 8 cols: Consented Project / Artifact Showcase */}
            <div className="space-y-8 lg:col-span-8">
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
              <div className="pt-6">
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

            {/* Right 4 cols: Side Rail Widgets */}
            <aside className="space-y-6 lg:col-span-4">
              <HallOfFameWidget
                entries={recognition.entries}
                periodName={recognition.periodName}
              />
              <CohortSnapshotWidget />
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}
