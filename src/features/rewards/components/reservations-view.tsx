import Link from "next/link";
import { managementHref } from "../utils/fulfillment";
import {
  reservationSnapshotSchema,
  type ReservationsResult,
  type ReservationRecord,
  type ReservationHold,
} from "../types/reservations";
import { receiptHref, reservationDate } from "../utils/reservations";
import { ReservationTerms } from "./reservation-terms";
type Data = Extract<ReservationsResult, { ok: true }>["data"];
export function ReservationReceipt({
  row,
  hold,
}: {
  row: ReservationRecord;
  hold: ReservationHold | undefined;
}) {
  const snapshot = reservationSnapshotSchema.safeParse(row.terms_snapshot);
  return (
    <section
      className="space-y-4 rounded-xl border border-border bg-card p-5"
      aria-label="Reservation receipt"
    >
      <h2 className="text-xl font-semibold">Recorded reservation</h2>
      <p>Status: {row.status.replaceAll("_", " ")}</p>
      <p>VC price snapshot: {row.vc_price} VC.</p>
      <p>
        {hold
          ? `VC hold: ${hold.amount} VC — ${hold.status}.`
          : "VC hold record unavailable. No released balance is assumed."}
      </p>
      <p>
        Collection deadline: {reservationDate(row.expires_at)} (India time). A
        passed deadline alone does not release a hold; the recorded hold status
        is authoritative.
      </p>
      {snapshot.success ? (
        <ReservationTerms snapshot={snapshot.data} />
      ) : (
        <p>
          Recorded terms could not be displayed. No current terms have been
          substituted for the snapshot.
        </p>
      )}
      {row.close_reason && <p>Closure reason: {row.close_reason}</p>}
      <p className="text-xs break-all text-muted-foreground">
        Request ID: {row.request_id}
      </p>
      <p className="text-sm text-muted-foreground">
        Reserved and ready-for-collection requests hold stock and VC. Final
        debit occurs only at confirmed fulfillment. Use the appropriate member
        or custodian controls to manage handover, release or substitution.
      </p>
    </section>
  );
}
export function ReservationsView({ data }: { data: Data }) {
  return (
    <div className="space-y-6">
      <p>
        Current available VC:{" "}
        {data.availableVc === null ? "Unavailable" : `${data.availableVc} VC`}.
        Active holds remain excluded; XP is unchanged.
      </p>
      {data.detailMissing && (
        <p role="status">
          No reservation was found for this account and request. If confirmation
          was interrupted, retry with the same request ID before starting
          another request.
        </p>
      )}
      {data.detail && (
        <ReservationReceipt
          row={data.detail}
          hold={data.holds.find(
            (hold) => hold.reservation_id === data.detail?.id,
          )}
        />
      )}
      {data.detail &&
        ["reserved", "ready_for_collection"].includes(data.detail.status) && (
          <Link
            className="inline-flex min-h-11 items-center text-primary underline"
            href={managementHref(data.detail.id)}
          >
            Manage this reservation
          </Link>
        )}
      {data.rows.length === 0 ? (
        <p>No recorded requests on this page.</p>
      ) : (
        <section aria-label="My reservation history" className="space-y-3">
          {data.rows.map((row) => {
            const snapshot = reservationSnapshotSchema.safeParse(
              row.terms_snapshot,
            );
            return (
              <article
                key={row.id}
                className="rounded-xl border border-border p-5"
              >
                <Link
                  className="inline-flex min-h-11 items-center font-semibold text-primary underline"
                  href={receiptHref(row.id)}
                >
                  {snapshot.success
                    ? `${snapshot.data.item} — ${snapshot.data.variant}`
                    : "Reservation details"}
                </Link>
                <p>
                  {row.status.replaceAll("_", " ")} · {row.vc_price} VC ·{" "}
                  {reservationDate(row.created_at)}
                </p>
                {["reserved", "ready_for_collection"].includes(row.status) && (
                  <Link
                    className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary underline"
                    href={managementHref(row.id)}
                  >
                    Manage / Cancel reservation
                  </Link>
                )}
              </article>
            );
          })}
        </section>
      )}
      <nav aria-label="Reservation history pages" className="flex gap-5">
        {data.query.before && (
          <Link
            className="inline-flex min-h-11 items-center text-primary underline"
            href="/rewards/reservations"
          >
            Latest requests
          </Link>
        )}
        {data.nextCursor && (
          <Link
            className="inline-flex min-h-11 items-center text-primary underline"
            href={`/rewards/reservations?${new URLSearchParams({ before: data.nextCursor })}`}
          >
            Older requests
          </Link>
        )}
      </nav>
    </div>
  );
}
