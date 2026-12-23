import React from "react";

import type { MyAward } from "../queries/get-my-awards";

/** One award as the member sees it: their share, and any correction history. */
export function ContributionAwardCard({ award }: { award: MyAward }) {
  const shared = award.myShareBps > 0 && award.myShareBps < 10000;

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-secondary-foreground uppercase">
            Award · {award.tier}
          </p>
          <p className="mt-1 text-sm text-foreground">
            {award.myXp} XP and {award.myVc} VC
            {shared
              ? ` (your ${(award.myShareBps / 100).toFixed(0)}% share of ${award.totalXp} XP and ${award.totalVc} VC)`
              : ""}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Issued {new Date(award.issuedAt).toLocaleDateString()}
            {award.sourceUrl && (
              <>
                {" · "}
                <a
                  href={award.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-primary underline"
                >
                  {award.sourceNumber
                    ? `Source pull request #${award.sourceNumber}`
                    : "Source pull request"}
                </a>
              </>
            )}
          </p>
        </div>
      </div>

      {award.corrections.length > 0 && (
        <div className="mt-3 space-y-2 rounded-lg border border-border bg-muted/40 p-3">
          <p className="text-xs font-semibold text-foreground">Corrections</p>
          {award.corrections.map((correction) => (
            <div key={correction.id} className="text-xs text-muted-foreground">
              <span className="text-foreground">{correction.reason}</span>
              {" · "}
              {new Date(correction.createdAt).toLocaleDateString()}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
