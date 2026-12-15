import type { CatalogueDetail } from "../types/catalogue";
import { reservationSnapshotSchema } from "../types/reservations";
export function reviewedSnapshot(detail: CatalogueDetail) {
  if (!detail.selectedVariant || !detail.terms) return null;
  const parsed = reservationSnapshotSchema.safeParse({
    item: detail.item.name,
    variant: detail.selectedVariant.label,
    vc_price: detail.selectedVariant.vc_price,
    terms_version: detail.terms.version_number,
    hold_duration: detail.terms.hold_duration,
    collection_window: detail.terms.collection_window,
    cancellation_terms: detail.terms.cancellation_terms,
    exchange_rules: detail.terms.exchange_rules,
  });
  return parsed.success ? parsed.data : null;
}
export function requestHref(request: string) {
  return `/rewards/reservations?${new URLSearchParams({ request })}`;
}
export function receiptHref(reservation: string) {
  return `/rewards/reservations?${new URLSearchParams({ reservation })}`;
}
export function reservationDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      }).format(date);
}
