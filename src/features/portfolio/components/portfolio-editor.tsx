import React from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import {
  addPortfolioItemAction,
  movePortfolioItemAction,
  removePortfolioItemAction,
  savePortfolioProfileAction,
  updatePortfolioItemAction,
} from "../actions/manage-portfolio";
import {
  summarisePortfolio,
  type PortfolioCandidate,
  type PortfolioItemView,
  type PortfolioSummary,
} from "../types/portfolio";

const fieldClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";

export function PortfolioEditor({
  portfolio,
  items,
  candidates,
}: {
  portfolio: PortfolioSummary | null;
  items: PortfolioItemView[];
  candidates: PortfolioCandidate[];
}) {
  const available = candidates.filter((candidate) => !candidate.added);

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold text-foreground">
          Portfolio details
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {summarisePortfolio(items)} These fields describe you, not the
          evidence.
        </p>

        <form action={savePortfolioProfileAction} className="mt-4 space-y-3">
          <div>
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor="headline"
            >
              Headline
            </label>
            <input
              className={fieldClass}
              defaultValue={portfolio?.headline ?? ""}
              id="headline"
              maxLength={200}
              name="headline"
              placeholder="Backend engineer, cohort 2026"
            />
          </div>
          <div>
            <label
              className="text-xs font-medium text-muted-foreground"
              htmlFor="summary"
            >
              Summary
            </label>
            <textarea
              className={fieldClass}
              defaultValue={portfolio?.summary ?? ""}
              id="summary"
              maxLength={5000}
              name="summary"
              placeholder="What you work on, and what you want to be known for."
              rows={4}
            />
          </div>
          <button
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
            type="submit"
          >
            Save details
          </button>
        </form>
      </section>

      <section>
        <h2 className="text-base font-semibold text-foreground">
          Your items ({items.length})
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Nothing here is visible to anyone else. Publication is a separate step
          with its own consent.
        </p>

        {items.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            No items yet. Add accepted learning evidence, an evaluated
            assessment, or a verified contribution below.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {items.map((item, index) => (
              <li
                key={item.id}
                className="rounded-xl border border-border bg-card p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">
                      {item.sourceLabel} · {item.sourceTitle}
                    </p>
                    <h3 className="mt-0.5 text-sm font-semibold text-foreground">
                      {item.publicTitle}
                    </h3>
                    {item.publicSummary ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {item.publicSummary}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    <form action={movePortfolioItemAction}>
                      <input name="itemId" type="hidden" value={item.id} />
                      <input name="direction" type="hidden" value="up" />
                      <button
                        aria-label="Move up"
                        className="rounded-md border border-border p-1.5 text-muted-foreground disabled:opacity-40"
                        disabled={index === 0}
                        type="submit"
                      >
                        <ArrowUp className="size-3.5" aria-hidden="true" />
                      </button>
                    </form>
                    <form action={movePortfolioItemAction}>
                      <input name="itemId" type="hidden" value={item.id} />
                      <input name="direction" type="hidden" value="down" />
                      <button
                        aria-label="Move down"
                        className="rounded-md border border-border p-1.5 text-muted-foreground disabled:opacity-40"
                        disabled={index === items.length - 1}
                        type="submit"
                      >
                        <ArrowDown className="size-3.5" aria-hidden="true" />
                      </button>
                    </form>
                    <form action={removePortfolioItemAction}>
                      <input name="itemId" type="hidden" value={item.id} />
                      <button
                        aria-label="Remove item"
                        className="rounded-md border border-border p-1.5 text-destructive"
                        type="submit"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  </div>
                </div>

                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground">
                    Edit public wording
                  </summary>
                  <form
                    action={updatePortfolioItemAction}
                    className="mt-2 space-y-2"
                  >
                    <input name="itemId" type="hidden" value={item.id} />
                    <input
                      className={fieldClass}
                      defaultValue={item.publicTitle}
                      maxLength={200}
                      name="publicTitle"
                    />
                    <textarea
                      className={fieldClass}
                      defaultValue={item.publicSummary ?? ""}
                      maxLength={5000}
                      name="publicSummary"
                      rows={3}
                    />
                    <button
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground"
                      type="submit"
                    >
                      Save item
                    </button>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-base font-semibold text-foreground">
          Evidence you can add ({available.length})
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Only your own accepted learning, evaluated assessments and verified
          contributions appear here.
        </p>

        {available.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            Nothing available yet. Accepted evidence appears here as it is
            verified.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {available.map((candidate) => (
              <li
                key={`${candidate.sourceType}:${candidate.sourceId}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {candidate.title}
                  </p>
                  {candidate.detail ? (
                    <p className="text-xs text-muted-foreground">
                      {candidate.detail}
                    </p>
                  ) : null}
                </div>
                <form action={addPortfolioItemAction}>
                  <input
                    name="sourceType"
                    type="hidden"
                    value={candidate.sourceType}
                  />
                  <input
                    name="sourceId"
                    type="hidden"
                    value={candidate.sourceId}
                  />
                  <input
                    name="publicTitle"
                    type="hidden"
                    value={candidate.title.slice(0, 200)}
                  />
                  <button
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground"
                    type="submit"
                  >
                    Add
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
