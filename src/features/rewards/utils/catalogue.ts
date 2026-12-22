import type { CatalogueDetail, CatalogueQuery } from "../types/catalogue";

export function catalogueHref(query: Partial<CatalogueQuery> = {}) {
  const params = new URLSearchParams();
  for (const key of [
    "q",
    "kind",
    "before",
    "item",
    "variant",
    "variantsBefore",
  ] as const) {
    if (query[key] && !(key === "kind" && query[key] === "all"))
      params.set(key, query[key]);
  }
  return `/rewards/catalogue${params.size ? `?${params}` : ""}`;
}
export function cataloguePage<T extends { id: string; created_at: string }>(
  rows: T[],
  size: number,
) {
  const items = rows.slice(0, size);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > size && last ? `${last.created_at}~${last.id}` : null,
  };
}
export function escapeCatalogueSearch(query: string) {
  return query.replace(/[\\%_]/g, "\\$&");
}
export function catalogueVc(value: number) {
  return `${new Intl.NumberFormat("en-IN").format(value)} VC`;
}
export function cataloguePrice(value: number | null) {
  return value !== null && Number.isSafeInteger(value) && value > 0
    ? catalogueVc(value)
    : "Price unavailable";
}
export function catalogueStock(value: number | null) {
  return value !== null && Number.isSafeInteger(value) && value >= 0
    ? value > 0
      ? `${value} available`
      : "Sold out"
    : "Availability unavailable";
}
export function catalogueAvailability(
  detail: CatalogueDetail,
  availableVc: number | null,
) {
  if (detail.variantUnavailable)
    return {
      ready: false,
      label: "Selected option unavailable",
      reason:
        "Choose a published option for this item. Another size will not be substituted automatically.",
    };
  const variant = detail.selectedVariant;
  if (!variant)
    return {
      ready: false,
      label: "Choose a size or option",
      reason: "Select the exact variant to check its price and received stock.",
    };
  if (
    detail.item.status !== "published" ||
    variant.status !== "published" ||
    variant.item_id !== detail.item.id
  )
    return {
      ready: false,
      label: "Option unavailable",
      reason: "Only published item variants can be considered for reservation.",
    };
  if (detail.item.kind === "benefit" && !detail.item.providerConfirmed)
    return {
      ready: false,
      label: "Provider confirmation pending",
      reason:
        "Provider rights and capacity must be confirmed before a benefit is available.",
    };
  if (!detail.terms || detail.terms.status !== "approved")
    return {
      ready: false,
      label: "Approved terms unavailable",
      reason:
        "Hold, collection, cancellation and exchange terms must be approved. No default terms are assumed.",
    };
  if (
    variant.vc_price === null ||
    !Number.isSafeInteger(variant.vc_price) ||
    variant.vc_price <= 0
  )
    return {
      ready: false,
      label: "Price unavailable",
      reason: "An unknown or zero proposed price is not a free offer.",
    };
  if (
    variant.available_qty === null ||
    !Number.isSafeInteger(variant.available_qty) ||
    variant.available_qty < 0
  )
    return {
      ready: false,
      label: "Availability unavailable",
      reason: "Confirmed stock could not be verified for this option.",
    };
  if (variant.available_qty === 0)
    return {
      ready: false,
      label: "Sold out",
      reason: "No received, unreserved stock is available for this option.",
    };
  if (availableVc === null || !Number.isSafeInteger(availableVc))
    return {
      ready: false,
      label: "Balance unavailable",
      reason:
        "Your available VC could not be verified. No balance has been assumed.",
    };
  if (availableVc < variant.vc_price)
    return {
      ready: false,
      label: "Insufficient available VC",
      reason:
        "Active holds reduce your available VC. Choosing a different size requires an explicit selection.",
    };
  return {
    ready: true,
    label: "Stock and balance checks passed",
    reason:
      "Final membership eligibility, approved terms, VC and stock are checked together when reserving. Browsing does not place a hold.",
  };
}
