import Link from "next/link";
import { notFound } from "next/navigation";
import { inventoryContext } from "../queries/inventory-context";
import { catalogueCursor } from "../types/catalogue";
import {
  reconciliationQuery,
  stockSnapshotSchema,
  stockSnapshot,
} from "../types/reconciliation";
import { InventoryForm } from "./inventory-form";
import { updateReconciliation } from "../actions/update-reconciliation";
import {
  reconciliationHref,
  reconciliationRecordHref,
} from "../utils/inventory";
export default async function ReconciliationWorkspace({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = reconciliationQuery.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const q = parsed.data;
  const { db, user, access } = await inventoryContext("reconcile", q);
  const { data: v, error } = await db
    .from("reward_variants")
    .select("*,reward_items!inner(name,kind)")
    .eq("id", q.variant)
    .eq("reward_items.kind", "merchandise")
    .maybeSingle();
  if (error) throw Error("Stock unavailable");
  if (!v) notFound();
  let counts = db
    .from("inventory_counts")
    .select("*")
    .eq("variant_id", v.id)
    .order("counted_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(21);
  if (q.countsBefore) {
    const cursor = catalogueCursor(q.countsBefore);
    if (!cursor.success) notFound();
    counts = counts.or(
      `counted_at.lt.${cursor.data.at},and(counted_at.eq.${cursor.data.at},id.lt.${cursor.data.id})`,
    );
  }
  let adjustments = db
    .from("stock_adjustments")
    .select("*")
    .eq("variant_id", v.id)
    .order("requested_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(21);
  if (q.adjustmentsBefore) {
    const cursor = catalogueCursor(q.adjustmentsBefore);
    if (!cursor.success) notFound();
    adjustments = adjustments.or(
      `requested_at.lt.${cursor.data.at},and(requested_at.eq.${cursor.data.at},id.lt.${cursor.data.id})`,
    );
  }
  const [c, a, current] = await Promise.all([
    counts,
    adjustments,
    db
      .from("inventory_counts")
      .select("*")
      .eq("variant_id", v.id)
      .eq("status", "pending_check")
      .maybeSingle(),
  ]);
  if (c.error || a.error || current.error)
    throw Error("Stock history unavailable");
  const href = (changes: Partial<typeof q> = {}) =>
    reconciliationHref({ ...q, ...changes });
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <Link className="underline" href={`/rewards/inventory?variant=${v.id}`}>
        Inventory
      </Link>
      <h1 className="text-3xl font-bold">Stock reconciliation</h1>
      <h2 className="text-xl font-semibold">
        {v.reward_items.name} · {v.sku} · {v.label}
      </h2>
      <p>
        Received {v.received_qty} · Held {v.reserved_qty} · Issued{" "}
        {v.fulfilled_qty} · Quarantined {v.quarantined_qty} · Available{" "}
        {v.available_qty}
      </p>
      <p>
        Physical book count: {v.received_qty - v.fulfilled_qty}, including held
        and quarantined units.
      </p>
      {v.reconciliation_blocked && (
        <p role="alert" className="rounded border p-4">
          Count mismatch: new reservations, preparation, substitution and
          handover are suspended. Existing VC and stock stay held. Cancellation,
          failed-handover release and expiry remain explicit actions on the
          reservation.
        </p>
      )}
      {access.receive && (
        <nav className="flex gap-5">
          <Link
            className="underline"
            href={reconciliationRecordHref(q, "count")}
          >
            Record or refresh physical count
          </Link>
          <Link
            className="underline"
            href={reconciliationRecordHref(q, "adjustment")}
          >
            Request stock exception
          </Link>
        </nav>
      )}
      <section className="space-y-4 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">Current physical observation</h2>
        {!current.data ? (
          <p>No count is awaiting an independent check.</p>
        ) : (
          <>
            <p>
              Observed {current.data.observed_quantity} · current book count{" "}
              {v.received_qty - v.fulfilled_qty} · difference{" "}
              {current.data.observed_quantity -
                (v.received_qty - v.fulfilled_qty)}
            </p>
            <p>{current.data.reason}</p>
            <p>
              Quantities must reconcile, approved linked corrections must
              explain counter changes, and external receipts/refunds require a
              refreshed count.
            </p>
            {current.data.counted_by !== user.id ? (
              <InventoryForm
                key={JSON.stringify([current.data, v])}
                base={{ op: "count_check", countId: current.data.id }}
                fields={[
                  {
                    name: "notes",
                    label: "Independent physical reconciliation notes",
                    type: "textarea",
                    required: true,
                    maxLength: 2000,
                  },
                ]}
                label="Confirm reconciled count"
                consent="I independently verified the physical count and its adjustments; I am not the count author."
                submitAction={updateReconciliation}
                returnTo={href()}
              />
            ) : (
              <p>
                Another global custodian or finance lead must independently
                check this count.
              </p>
            )}
          </>
        )}
      </section>
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Stock exceptions</h2>
        <p>
          The approvals desk owns approval decisions. The checker applies only a
          matching approved stock exception; approval alone never changes
          counters.
        </p>
        {!a.data?.length && <p>No stock exceptions on this page.</p>}
        {a.data?.slice(0, 20).map((row) => {
          const snapshot = stockSnapshotSchema.safeParse(row.stock_snapshot);
          const canApply =
            Boolean(row.approval_request_id) &&
            row.count_id === (current.data?.id ?? null) &&
            current.data?.counted_by !== user.id &&
            snapshot.success &&
            JSON.stringify(stockSnapshot(snapshot.data)) ===
              JSON.stringify(stockSnapshot(v));
          return (
            <article key={row.id} className="space-y-3 rounded border p-4">
              <h3 className="font-semibold">
                {row.adjustment_type.replaceAll("_", " ")} · {row.quantity}{" "}
                units · {row.status}
              </h3>
              <p>
                Requested {row.requested_at} · {row.reason}
              </p>
              <p className="break-all">
                Adjustment reference: {row.id}
                {row.count_id ? ` · Physical count: ${row.count_id}` : ""}
              </p>
              <SnapshotText value={row.stock_snapshot} />
              {row.approval_request_id ? (
                <Link
                  className="underline"
                  href={`/approvals/${row.approval_request_id}`}
                >
                  Open approval and evidence
                </Link>
              ) : (
                <p>
                  Legacy adjustment has no linked operational approval and
                  cannot be applied through this flow.
                </p>
              )}
              {row.status === "pending_check" ? (
                row.requested_by !== user.id ? (
                  <>
                    {!canApply && (
                      <p>
                        Application is unavailable. Review the linked approval,
                        current count and stock snapshot. You can still reject
                        this request.
                      </p>
                    )}
                    <InventoryForm
                      key={JSON.stringify([row, v, current.data?.id])}
                      base={{ op: "stock_check", adjustmentId: row.id }}
                      fields={[
                        {
                          name: "confirm",
                          label: "Independent decision",
                          type: "select",
                          required: true,
                          options: [
                            { value: "false", label: "Reject this adjustment" },
                            ...(canApply
                              ? [
                                  {
                                    value: "true",
                                    label:
                                      "Apply the exact approved stock exception",
                                  },
                                ]
                              : []),
                          ],
                        },
                        {
                          name: "notes",
                          label: "Independent stock-check notes",
                          type: "textarea",
                          required: true,
                          maxLength: 2000,
                        },
                      ]}
                      label="Record stock check"
                      consent="I am not the requester and independently reviewed this decision. Applying a count adjustment also requires an independent count checker."
                      submitAction={updateReconciliation}
                      returnTo={href()}
                    />
                  </>
                ) : (
                  <p>Another authorized checker must decide this adjustment.</p>
                )
              ) : (
                <p>
                  Checked {row.checked_at} · {row.check_notes}
                </p>
              )}
            </article>
          );
        })}
        {(a.data?.length ?? 0) > 20 && (
          <Link
            className="underline"
            href={href({
              adjustmentsBefore: `${a.data![19].requested_at}~${a.data![19].id}`,
            })}
          >
            Older stock exceptions
          </Link>
        )}
        {q.adjustmentsBefore && (
          <Link
            className="ml-4 underline"
            href={href({ adjustmentsBefore: undefined })}
          >
            Latest stock exceptions
          </Link>
        )}
      </section>
      <section>
        <h2 className="text-xl font-semibold">Physical-count history</h2>
        {!c.data?.length && <p>No observations on this page.</p>}
        <ul className="space-y-3">
          {c.data?.slice(0, 20).map((row) => (
            <li key={row.id} className="rounded border p-4">
              <p>
                {row.counted_at} · observed {row.observed_quantity} ·{" "}
                {row.status}
              </p>
              <p>{row.reason}</p>
              <p className="break-all">
                Count reference: {row.id}
                {row.supersedes_id ? ` · Supersedes ${row.supersedes_id}` : ""}
              </p>
              {row.checked_at && (
                <p>
                  Checked {row.checked_at} · {row.check_notes}
                </p>
              )}
            </li>
          ))}
        </ul>
        {(c.data?.length ?? 0) > 20 && (
          <Link
            className="underline"
            href={href({
              countsBefore: `${c.data![19].counted_at}~${c.data![19].id}`,
            })}
          >
            Older counts
          </Link>
        )}
        {q.countsBefore && (
          <Link
            className="ml-4 underline"
            href={href({ countsBefore: undefined })}
          >
            Latest counts
          </Link>
        )}
      </section>
    </main>
  );
}

function SnapshotText({ value }: { value: unknown }) {
  const parsed = stockSnapshotSchema.safeParse(value);
  if (!parsed.success) return null;
  const r = parsed.data;
  return (
    <p>
      Book stock at request: received {r.received_qty}, held {r.reserved_qty},
      issued {r.fulfilled_qty}, quarantined {r.quarantined_qty}.
    </p>
  );
}
