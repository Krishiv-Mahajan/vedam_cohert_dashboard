import Link from "next/link";
import { Package, ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import type {
  CatalogueData,
  CatalogueDetail,
  CatalogueQuery,
} from "../types/catalogue";
import {
  catalogueAvailability,
  cataloguePrice,
  catalogueStock,
  catalogueHref,
  catalogueVc,
} from "../utils/catalogue";
import { CatalogueDrawer } from "./catalogue-drawer";

export function CatalogueView({ data }: { data: CatalogueData }) {
  const { query } = data;
  const closeHref = catalogueHref({
    q: query.q,
    kind: query.kind,
    before: query.before,
  });
  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="text-sm font-medium text-muted-foreground">
          Your available VC
        </h2>
        <p className="mt-2 text-2xl font-semibold tabular-nums">
          {data.availableVc === null
            ? "Balance unavailable"
            : catalogueVc(data.availableVc)}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Available VC excludes active holds. Browsing does not reserve stock or
          place a VC hold. Required teaching stays accessible without VC.
        </p>
      </div>
      {data.availableVc === null && (
        <p role="status" className="text-sm text-muted-foreground">
          Your balance could not be verified. You can browse, but affordability
          is unknown.
        </p>
      )}
      <form
        key={JSON.stringify([query.q, query.kind])}
        action="/rewards/catalogue"
        method="get"
        className="flex flex-col gap-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label
            htmlFor="catalogue-search"
            className="mb-2 block text-sm font-medium"
          >
            Search reward names
          </label>
          <input
            id="catalogue-search"
            name="q"
            defaultValue={query.q}
            maxLength={100}
            className="min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        <div>
          <label
            htmlFor="catalogue-kind"
            className="mb-2 block text-sm font-medium"
          >
            Category
          </label>
          <select
            id="catalogue-kind"
            name="kind"
            defaultValue={query.kind}
            className="min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">All rewards</option>
            <option value="merchandise">Merchandise</option>
            <option value="benefit">Benefits &amp; passes</option>
          </select>
        </div>
        <Button type="submit" className="min-h-11">
          Apply filters
        </Button>
        <Button variant="outline" className="min-h-11" asChild>
          <Link href="/rewards/catalogue">Reset</Link>
        </Button>
      </form>
      {data.itemUnavailable && (
        <p
          role="status"
          className="rounded-xl border border-border bg-muted p-5 text-sm"
        >
          This reward is unavailable. Only published items can be opened.
        </p>
      )}
      {data.items.length === 0 ? (
        <EmptyState
          icon={Package}
          title={
            query.q || query.kind !== "all"
              ? "No matching rewards"
              : query.before
                ? "No older rewards"
                : "No confirmed rewards published yet"
          }
          description="Proposed stock and draft quotes are not redeemable inventory. Check back after items and terms are confirmed."
        />
      ) : (
        <section
          aria-label="Published rewards"
          className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
        >
          {data.items.map((item) => (
            <article
              key={item.id}
              className="flex flex-col rounded-xl border border-border bg-card p-5"
            >
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {item.kind === "merchandise" ? "Merchandise" : "Benefit / pass"}
              </p>
              <h2 className="mt-3 text-xl font-semibold">{item.name}</h2>
              <p className="mt-3 line-clamp-3 text-sm whitespace-pre-wrap text-muted-foreground">
                {item.description ||
                  "Open the item to review its options and approved terms."}
              </p>
              <Button variant="outline" className="mt-6 min-h-11" asChild>
                <Link
                  href={catalogueHref({
                    ...query,
                    item: item.id,
                    variant: undefined,
                    variantsBefore: undefined,
                  })}
                  scroll={false}
                  aria-label={`View options and terms for ${item.name}`}
                >
                  View sizes, price &amp; terms
                </Link>
              </Button>
            </article>
          ))}
        </section>
      )}
      <nav
        aria-label="Catalogue pages"
        className="flex flex-wrap justify-between gap-3"
      >
        <span>
          {query.before && (
            <Button asChild variant="outline" className="min-h-11">
              <Link href={catalogueHref({ q: query.q, kind: query.kind })}>
                <ArrowLeft aria-hidden="true" />
                Latest rewards
              </Link>
            </Button>
          )}
        </span>
        {data.nextCursor && (
          <Button asChild variant="outline" className="min-h-11">
            <Link
              href={catalogueHref({
                q: query.q,
                kind: query.kind,
                before: data.nextCursor,
              })}
            >
              Older rewards
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )}
      </nav>
      {data.detail && (
        <CatalogueDrawer name={data.detail.item.name} closeHref={closeHref}>
          <CatalogueDetailView
            detail={data.detail}
            query={query}
            availableVc={data.availableVc}
          />
        </CatalogueDrawer>
      )}
    </div>
  );
}

export function CatalogueDetailView({
  detail,
  query,
  availableVc,
}: {
  detail: CatalogueDetail;
  query: CatalogueQuery;
  availableVc: number | null;
}) {
  const state = catalogueAvailability(detail, availableVc);
  const selected = detail.selectedVariant;
  return (
    <div className="mt-6 space-y-6">
      {detail.item.description && (
        <p className="text-sm whitespace-pre-wrap text-muted-foreground">
          {detail.item.description}
        </p>
      )}
      <section aria-labelledby="catalogue-options">
        <h3 id="catalogue-options" className="text-lg font-semibold">
          Choose an exact size or option
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Availability is received stock minus reserved, fulfilled and
          quarantined units. Proposed shipments do not count.
        </p>
        {detail.variants.length === 0 ? (
          <p className="mt-4 rounded-lg bg-muted p-4 text-sm">
            No published options available.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {detail.variants.map((variant) => (
              <li
                key={variant.id}
                className="rounded-lg border border-border p-4"
              >
                <Link
                  aria-current={
                    selected?.id === variant.id ? "true" : undefined
                  }
                  href={catalogueHref({
                    ...query,
                    item: detail.item.id,
                    variant: variant.id,
                  })}
                  scroll={false}
                  className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {variant.label}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {cataloguePrice(variant.vc_price)} ·{" "}
                  {catalogueStock(variant.available_qty)}
                </p>
                <p className="mt-1 text-xs break-all text-muted-foreground">
                  SKU: {variant.sku}
                </p>
              </li>
            ))}
          </ul>
        )}
        <nav
          aria-label="Reward option pages"
          className="mt-4 flex flex-wrap gap-3"
        >
          {query.variantsBefore && (
            <Link
              href={catalogueHref({
                ...query,
                item: detail.item.id,
                variantsBefore: undefined,
                variant: undefined,
              })}
              scroll={false}
              className="inline-flex min-h-11 items-center text-sm text-primary underline"
            >
              Latest options
            </Link>
          )}
          {detail.nextCursor && (
            <Link
              href={catalogueHref({
                ...query,
                item: detail.item.id,
                variantsBefore: detail.nextCursor,
                variant: undefined,
              })}
              scroll={false}
              className="inline-flex min-h-11 items-center text-sm text-primary underline"
            >
              More options
            </Link>
          )}
        </nav>
      </section>
      <section
        aria-label="Selected option check"
        className="rounded-xl border border-border bg-muted p-5"
      >
        <h3 className="font-semibold">{state.label}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{state.reason}</p>
        {selected && (
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Selected option</dt>
              <dd>{selected.label}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Your available VC</dt>
              <dd>
                {availableVc === null ? "Unknown" : catalogueVc(availableVc)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Option price</dt>
              <dd>{cataloguePrice(selected.vc_price)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Confirmed availability</dt>
              <dd>{catalogueStock(selected.available_qty)}</dd>
            </div>
          </dl>
        )}
      </section>
      {state.ready && selected && (
        <Button asChild className="min-h-11">
          <Link
            href={`/rewards/reserve?${new URLSearchParams({ item: detail.item.id, variant: selected.id })}`}
          >
            Review reservation and terms
          </Link>
        </Button>
      )}
      <section aria-labelledby="catalogue-terms">
        <h3 id="catalogue-terms" className="text-lg font-semibold">
          Offer terms
        </h3>
        {detail.terms ? (
          <dl className="mt-4 space-y-4 text-sm">
            <Term
              label="Approved version"
              value={String(detail.terms.version_number)}
            />
            <Term label="Hold duration" value={detail.terms.hold_duration} />
            <Term
              label="Collection window"
              value={detail.terms.collection_window}
            />
            <Term
              label="Cancellation"
              value={detail.terms.cancellation_terms}
            />
            <Term
              label="Exchange and substitution"
              value={detail.terms.exchange_rules}
            />
          </dl>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Approved terms are unavailable. No standard terms, hold duration or
            free price are assumed.
          </p>
        )}
      </section>
    </div>
  );
}
function Term({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words whitespace-pre-wrap">{value}</dd>
    </div>
  );
}
