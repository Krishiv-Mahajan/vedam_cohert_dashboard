import React from "react";
import { ArrowDown, ArrowUp, Eye, ShieldCheck, Trash2 } from "lucide-react";
import {
  addPortfolioItemAction,
  givePortfolioConsentAction,
  movePortfolioItemAction,
  removePortfolioItemAction,
  savePortfolioProfileAction,
  updatePortfolioItemAction,
  withdrawPortfolioConsentAction,
} from "../actions/manage-portfolio";
import {
  PUBLICATION_STATUS_LABELS,
  buildPublicPortfolioPreview,
  isPublicationActive,
  summarisePortfolio,
  type ConsentPolicyState,
  type PortfolioCandidate,
  type PortfolioItemView,
  type PortfolioSummary,
  type PublicationStatus,
} from "../types/portfolio";

const fieldClass =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground";

function publicationBadgeClass(status: PublicationStatus | "private"): string {
  switch (status) {
    case "published":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "pending_approval":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "withdrawn":
    case "removed":
    case "rejected":
      return "bg-muted text-muted-foreground border-border";
    default:
      return "bg-secondary text-secondary-foreground border-border";
  }
}

export function PortfolioEditor({
  portfolio,
  items,
  candidates,
  consentPolicy,
}: {
  portfolio: PortfolioSummary | null;
  items: PortfolioItemView[];
  candidates: PortfolioCandidate[];
  consentPolicy: ConsentPolicyState;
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
          evidence. Wallet, contact, rubric, and support data never appear on
          public surfaces.
        </p>

        <form action={savePortfolioProfileAction} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                className="text-xs font-medium text-muted-foreground"
                htmlFor="publicDisplayName"
              >
                Public display name
              </label>
              <input
                className={fieldClass}
                defaultValue={portfolio?.publicDisplayName ?? ""}
                id="publicDisplayName"
                maxLength={100}
                name="publicDisplayName"
                placeholder="How you appear on approved public showcases"
              />
            </div>
            <div>
              <label
                className="text-xs font-medium text-muted-foreground"
                htmlFor="publicSlug"
              >
                Public slug (optional)
              </label>
              <input
                className={fieldClass}
                defaultValue={portfolio?.publicSlug ?? ""}
                id="publicSlug"
                maxLength={63}
                name="publicSlug"
                pattern="[a-z0-9][a-z0-9-]{2,62}"
                placeholder="dev-jaiswal"
              />
            </div>
          </div>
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
          Each item requires its own preview and publication consent. An
          independent publisher approves selected items before they appear on
          the public showcase.
        </p>

        {!consentPolicy.available ? (
          <p className="mt-3 rounded-lg border border-amber-300 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950">
            {consentPolicy.reason}
          </p>
        ) : null}

        {items.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
            No items yet. Add accepted learning evidence, an evaluated
            assessment, or a verified contribution below.
          </p>
        ) : (
          <ul className="mt-3 space-y-4">
            {items.map((item, index) => {
              const statusKey = item.publication?.status ?? "private";
              const activePublication = isPublicationActive(item.publication);
              const preview = buildPublicPortfolioPreview(portfolio, item);

              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium text-muted-foreground">
                          {item.sourceLabel} · {item.sourceTitle}
                        </p>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${publicationBadgeClass(statusKey)}`}
                        >
                          {PUBLICATION_STATUS_LABELS[statusKey]}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-semibold text-foreground">
                        {item.publicTitle}
                      </h3>
                      {item.publicSummary ? (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.publicSummary}
                        </p>
                      ) : null}
                      {item.publication &&
                      item.publication.endedAt &&
                      item.publication.endReason ? (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Last status note: {item.publication.endReason}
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

                  {/* Allow-listed public field preview */}
                  <details className="mt-3 rounded-lg border border-border bg-background/60 px-3 py-2">
                    <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Eye
                        className="size-3.5 text-primary"
                        aria-hidden="true"
                      />
                      Preview public fields
                    </summary>
                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="font-medium text-muted-foreground">
                          Display name
                        </dt>
                        <dd className="text-foreground">
                          {preview.displayName}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted-foreground">
                          Category
                        </dt>
                        <dd className="text-foreground">
                          {preview.sourceLabel}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted-foreground">
                          Public title
                        </dt>
                        <dd className="text-foreground">
                          {preview.publicTitle}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium text-muted-foreground">
                          Headline
                        </dt>
                        <dd className="text-foreground">
                          {preview.headline ?? "Not set"}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="font-medium text-muted-foreground">
                          Public summary
                        </dt>
                        <dd className="text-foreground">
                          {preview.publicSummary ?? "Not set"}
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                      Excluded from public surfaces: private evidence links,
                      reviewer notes, contact details, wallet balances, support
                      records, and rubric internals.
                    </p>
                  </details>

                  {/* Publication consent or withdrawal */}
                  <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
                    {activePublication && item.publication ? (
                      <form
                        action={withdrawPortfolioConsentAction}
                        className="flex flex-wrap items-end justify-between gap-3"
                      >
                        <input
                          name="publicationId"
                          type="hidden"
                          value={item.publication.id}
                        />
                        <div className="min-w-[200px] flex-1">
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                            <ShieldCheck
                              className="size-3.5 text-primary"
                              aria-hidden="true"
                            />
                            {item.publication.status === "published"
                              ? "This item is published with your consent."
                              : "Consent recorded — awaiting independent publisher review."}
                          </p>
                          <label
                            className="mt-2 block text-[11px] font-medium text-muted-foreground"
                            htmlFor={`withdraw-reason-${item.id}`}
                          >
                            Withdrawal reason (optional)
                          </label>
                          <input
                            className="mt-1 w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground"
                            id={`withdraw-reason-${item.id}`}
                            maxLength={500}
                            name="reason"
                            placeholder="Why you are withdrawing this item"
                          />
                        </div>
                        <button
                          className="rounded-lg border border-destructive/40 bg-background px-3 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/5"
                          type="submit"
                        >
                          Withdraw consent
                        </button>
                      </form>
                    ) : (
                      <form
                        action={givePortfolioConsentAction}
                        className="flex flex-wrap items-center justify-between gap-3"
                      >
                        <input name="itemId" type="hidden" value={item.id} />
                        <label className="flex items-start gap-2 text-xs text-foreground">
                          <input
                            className="mt-0.5"
                            disabled={!consentPolicy.available}
                            name="consentConfirmed"
                            required
                            type="checkbox"
                          />
                          <span>
                            I consent to publishing only the previewed fields
                            above (subject to independent publisher approval).
                          </span>
                        </label>
                        <button
                          className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                          disabled={!consentPolicy.available}
                          type="submit"
                        >
                          Give consent for publication
                        </button>
                      </form>
                    )}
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
                      {activePublication ? (
                        <p className="text-[11px] text-amber-800">
                          Saving changes withdraws the active publication or
                          review request so you can give fresh consent.
                        </p>
                      ) : null}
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
              );
            })}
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
