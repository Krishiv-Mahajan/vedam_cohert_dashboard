import Link from "next/link";
import type { FulfillmentResult, LifecycleDetail } from "../types/fulfillment";
import { reservationSnapshotSchema } from "../types/reservations";
import { reservationDate } from "../utils/reservations";
import { fulfillmentHref } from "../utils/fulfillment";
import { ReservationReceipt } from "./reservations-view";
import { LifecycleControls } from "./lifecycle-controls";
export function LifecycleDetailView({
  detail,
  mode,
}: {
  detail: LifecycleDetail;
  mode: "member" | "staff";
}) {
  const { row, hold } = detail;
  return (
    <section className="space-y-5" aria-label="Reservation lifecycle">
      {mode === "staff" && detail.memberReference && (
        <p className="break-all">
          Member reference: {detail.memberReference}. Verify the actual member
          before handover.
        </p>
      )}
      <ReservationReceipt row={row} hold={hold ?? undefined} />
      <dl className="space-y-3 rounded-xl border border-border p-5 text-sm">
        <div>
          <dt>Ready for collection</dt>
          <dd>
            {row.ready_at ? reservationDate(row.ready_at) : "Not recorded"}
          </dd>
        </div>
        <div>
          <dt>Member-agreed option reference</dt>
          <dd className="break-all">
            {detail.agreedOption
              ? `${detail.agreedOption.label} · SKU ${detail.agreedOption.sku} · ${row.substitute_variant_id}`
              : row.substitute_variant_id
                ? `${row.substitute_variant_id} (catalogue description unavailable)`
                : "No substitute agreed"}
            {row.substitute_agreed_at
              ? ` · ${reservationDate(row.substitute_agreed_at)}`
              : ""}
          </dd>
        </div>
        <div>
          <dt>Actual handed-over option reference</dt>
          <dd className="break-all">
            {detail.fulfilledOption
              ? `${detail.fulfilledOption.label} · SKU ${detail.fulfilledOption.sku} · ${row.fulfilled_variant_id}`
              : row.fulfilled_variant_id
                ? `${row.fulfilled_variant_id} (catalogue description unavailable)`
                : "No handover recorded"}
          </dd>
        </div>
        <div>
          <dt>Member acknowledgment</dt>
          <dd>
            {row.member_acknowledged_at
              ? reservationDate(row.member_acknowledged_at)
              : "Not recorded"}
          </dd>
        </div>
        <div>
          <dt>Final debit reference</dt>
          <dd className="break-all">
            {hold?.debit_transaction_id ?? "No debit reference available"}
          </dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Option labels and SKUs above are readable catalogue references. The
        stored option IDs, consent/acknowledgment timestamps and original
        receipt remain the recorded history.
      </p>
      <LifecycleControls
        detail={detail}
        mode={mode}
        deadlinePassed={detail.deadlinePassed}
      />
    </section>
  );
}
type Data = Extract<FulfillmentResult, { ok: true }>["data"];
export function FulfillmentView({ data }: { data: Data }) {
  return (
    <div className="space-y-6">
      <nav aria-label="Fulfillment states" className="flex flex-wrap gap-5">
        {(["open", "overdue", "closed"] as const).map((state) => (
          <Link
            key={state}
            href={`/rewards/fulfillment?${new URLSearchParams({ state })}`}
            aria-current={state === data.query.state ? "page" : undefined}
            className="inline-flex min-h-11 items-center text-primary underline"
          >
            {state === "overdue"
              ? "Past deadline, not released"
              : state === "closed"
                ? "Recorded outcomes"
                : "Open holds"}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-muted-foreground">
        Expiry is recorded manually by an authorized custodian here. No
        scheduled worker is configured by this feature. A deadline alone does
        not release VC or stock.
      </p>
      {data.detailMissing && (
        <p role="status">This reservation is unavailable.</p>
      )}
      {data.detail && <LifecycleDetailView detail={data.detail} mode="staff" />}
      {data.rows.length === 0 ? (
        <p>No requests in this view.</p>
      ) : (
        <section aria-label="Fulfillment queue" className="space-y-4">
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
                  href={fulfillmentHref(row.id, data.query)}
                >
                  {snapshot.success
                    ? `${snapshot.data.item} — ${snapshot.data.variant}`
                    : "Reservation details"}
                </Link>
                <p>
                  {row.status.replaceAll("_", " ")} · {row.vc_price} VC ·
                  deadline {reservationDate(row.expires_at)}
                </p>
                <p className="text-xs break-all text-muted-foreground">
                  Member reference: {row.user_id} · request: {row.request_id}
                </p>
              </article>
            );
          })}
        </section>
      )}
      <nav aria-label="Fulfillment queue pages" className="flex gap-5">
        {data.query.before && (
          <Link
            className="inline-flex min-h-11 items-center text-primary underline"
            href={`/rewards/fulfillment?${new URLSearchParams({ state: data.query.state })}`}
          >
            Latest requests
          </Link>
        )}
        {data.nextCursor && (
          <Link
            className="inline-flex min-h-11 items-center text-primary underline"
            href={`/rewards/fulfillment?${new URLSearchParams({ state: data.query.state, before: data.nextCursor })}`}
          >
            Older requests
          </Link>
        )}
      </nav>
    </div>
  );
}
