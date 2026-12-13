import type { ReservationSnapshot } from "../types/reservations";
export function ReservationTerms({
  snapshot,
}: {
  snapshot: ReservationSnapshot;
}) {
  return (
    <dl className="space-y-3 text-sm">
      {[
        ["Item", snapshot.item],
        ["Exact option", snapshot.variant],
        ["VC to hold", `${snapshot.vc_price} VC`],
        ["Terms version", String(snapshot.terms_version)],
        ["Hold duration", snapshot.hold_duration],
        ["Collection window", snapshot.collection_window],
        ["Cancellation", snapshot.cancellation_terms],
        ["Exchange and substitution", snapshot.exchange_rules],
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="font-medium text-muted-foreground">{label}</dt>
          <dd className="mt-1 break-words whitespace-pre-wrap">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
