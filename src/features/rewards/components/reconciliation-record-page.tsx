import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { inventoryContext } from "../queries/inventory-context";
import {
  reconciliationRecordQuery,
  stockSnapshot,
} from "../types/reconciliation";
import { InventoryForm, type InventoryField } from "./inventory-form";
import { updateReconciliation } from "../actions/update-reconciliation";
export default async function ReconciliationRecordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = reconciliationRecordQuery.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const q = parsed.data;
  const { db, user, access } = await inventoryContext("reconcile_record", q);
  if (!access.receive) redirect("/access-denied");
  if (!q.request)
    redirect(
      `/rewards/inventory/reconcile/record?${new URLSearchParams({ variant: q.variant, kind: q.kind, request: randomUUID() })}`,
    );
  const back = `/rewards/inventory/reconcile?variant=${q.variant}`;
  const existing =
    q.kind === "count"
      ? await db
          .from("inventory_counts")
          .select("id,variant_id,counted_by")
          .eq("id", q.request)
          .maybeSingle()
      : await db
          .from("stock_adjustments")
          .select("id,variant_id,requested_by")
          .eq("id", q.request)
          .maybeSingle();
  if (existing.error) throw Error("Reconciliation request unavailable");
  if (existing.data) {
    const actor =
      "counted_by" in existing.data
        ? existing.data.counted_by
        : existing.data.requested_by;
    if (actor !== user.id || existing.data.variant_id !== q.variant) notFound();
    return (
      <main className="mx-auto max-w-2xl space-y-4 p-6">
        <h1 className="text-xl font-bold">Request already recorded</h1>
        <p>
          This request ID has a saved record. Review it before starting another
          request.
        </p>
        <Link className="underline" href={back}>
          View reconciliation history
        </Link>
      </main>
    );
  }
  const [{ data: v, error }, { data: count, error: countError }] =
    await Promise.all([
      db
        .from("reward_variants")
        .select("*,reward_items!inner(name,kind)")
        .eq("id", q.variant)
        .eq("reward_items.kind", "merchandise")
        .maybeSingle(),
      db
        .from("inventory_counts")
        .select("id,observed_quantity")
        .eq("variant_id", q.variant)
        .eq("status", "pending_check")
        .maybeSingle(),
    ]);
  if (error || countError) throw Error("Reconciliation unavailable");
  if (!v) notFound();
  const fields: InventoryField[] =
    q.kind === "count"
      ? [
          {
            name: "observed",
            label: "Physically on hand, including held and quarantined units",
            type: "number",
            required: true,
          },
          {
            name: "notes",
            label: "Count evidence and reason for this observation",
            type: "textarea",
            required: true,
            maxLength: 2000,
          },
        ]
      : [
          {
            name: "kind",
            label: "Adjustment type",
            type: "select",
            required: true,
            options: [
              { value: "quarantine", label: "Quarantine suspect units" },
              {
                value: "release_quarantine",
                label: "Release quarantined units",
              },
              {
                value: "write_off_quarantined",
                label: "Write off quarantined units",
              },
              ...(count &&
              count.observed_quantity !== v.received_qty - v.fulfilled_qty
                ? [
                    {
                      value: "count_correction",
                      label: "Correct the recorded physical count difference",
                    },
                  ]
                : []),
            ],
          },
          {
            name: "quantity",
            label: "Units (negative only for a count correction)",
            type: "number",
            min: -2147483647,
            required: true,
          },
          {
            name: "notes",
            label: "Adjustment reason and supporting evidence",
            type: "textarea",
            required: true,
            maxLength: 2000,
          },
        ];
  const base = {
    op: q.kind,
    requestId: q.request,
    variantId: v.id,
    expectedSnapshot: stockSnapshot(v),
    ...(q.kind === "count"
      ? count
        ? { supersedesId: count.id }
        : {}
      : count
        ? { countId: count.id }
        : {}),
  };
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-6">
      <Link href={back} className="underline">
        Reconciliation history
      </Link>
      <h1 className="text-2xl font-bold">
        {q.kind === "count"
          ? "Record physical count"
          : "Request stock exception"}
        : {v.reward_items.name} · {v.sku} · {v.label}
      </h1>
      <p>
        Book stock on hand: {v.received_qty - v.fulfilled_qty}. This includes{" "}
        {v.reserved_qty} held and {v.quarantined_qty} quarantined units; already
        issued units are excluded.
      </p>
      {count && (
        <p>
          Open physical observation: {count.observed_quantity} units. Current
          difference:{" "}
          {count.observed_quantity - (v.received_qty - v.fulfilled_qty)}. A new
          count supersedes the earlier observation and keeps any suspension
          until independent reconciliation.
        </p>
      )}
      <p>
        {q.kind === "count"
          ? "A mismatch pauses new reservations, preparation, substitution and handover. Existing VC/stock holds remain active; explicit cancellation or expiry can release them."
          : "Submitting creates one linked operational stock-exception request. Stock changes only after that exact request is approved and a different checker applies the adjustment. Changed stock requires fresh review."}{" "}
        Keep this request URL for recovery after an interrupted response.
      </p>
      <InventoryForm
        key={q.request}
        base={base}
        fields={fields}
        label={
          q.kind === "count"
            ? "Record count"
            : "Submit stock exception for approval"
        }
        submitAction={updateReconciliation}
        returnTo={back}
      />
    </main>
  );
}
