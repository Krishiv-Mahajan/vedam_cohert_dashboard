import Link from "next/link";
import { notFound } from "next/navigation";
import { inventoryQuerySchema, type InventoryQuery } from "../types/inventory";
import { inventoryContext } from "@/features/rewards/queries/inventory-context";
import { InventoryForm } from "@/features/rewards/components/inventory-form";
import {
  inventoryHref,
  inventoryDraftHref,
  inventoryRecordHref,
} from "@/features/rewards/utils/inventory";
export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = inventoryQuerySchema.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const p = parsed.data;
  const { db, user, access } = await inventoryContext("workspace", p);
  let list = db
    .from("reward_variants")
    .select("id,item_id,sku,label,status,reward_items!inner(name,kind)")
    .eq("reward_items.kind", "merchandise")
    .order("sku")
    .limit(51);
  if (typeof p.after === "string") list = list.gt("sku", p.after);
  const { data: variants, error } = await list;
  if (error) throw Error("Inventory unavailable");
  const selected = typeof p.variant === "string" ? p.variant : undefined;
  const { data: v, error: ve } = selected
    ? await db
        .from("reward_variants")
        .select("*,reward_items!inner(name,kind,offer_terms_id,status)")
        .eq("id", selected)
        .eq("reward_items.kind", "merchandise")
        .maybeSingle()
    : { data: null, error: null };
  if (ve) throw Error("Inventory unavailable");
  if (selected && !v) notFound();
  const { data: totals, error: totalsError } = v
    ? await db.rpc("get_inventory_item_totals", { p_item_id: v.item_id })
    : { data: null, error: null };
  if (totalsError) throw Error("Inventory totals unavailable");
  const href = (changes: Partial<InventoryQuery> = {}) =>
    inventoryHref(p, changes);
  let movements = db
    .from("stock_movements")
    .select("id::text,movement,quantity,receipt_id,created_at")
    .eq("variant_id", selected ?? "00000000-0000-0000-0000-000000000000")
    .order("id", { ascending: false })
    .limit(51);
  if (typeof p.before === "string") movements = movements.lt("id", p.before);
  let receipts = db
    .from("inventory_receipts")
    .select("*")
    .eq("variant_id", selected ?? "00000000-0000-0000-0000-000000000000")
    .order("id")
    .limit(51);
  if (typeof p.receipts === "string") receipts = receipts.gt("id", p.receipts);
  const { data: allProgrammeTerms, error: termsError } = await db
    .from("reward_offer_terms")
    .select(
      "id,version_number,status,drafted_by,collection_window,cancellation_terms,exchange_rules,hold_duration",
    )
    .is("benefit_item_id", null)
    .in("status", ["draft", "approved"])
    .order("version_number", { ascending: false })
    .limit(20);
  if (termsError) throw Error("Offer terms unavailable");
  const draftTerms = (allProgrammeTerms ?? []).filter(
    (t) => t.status === "draft",
  );
  const latestApprovedTerms = (allProgrammeTerms ?? []).filter(
    (t) => t.status === "approved",
  );

  const [mr, rr, pr, tr] = v
    ? await Promise.all([
        movements,
        receipts,
        db
          .from("inventory_plans")
          .select("id,proposed_quantity,proposed_unit_cost,notes,created_at")
          .eq("variant_id", v.id)
          .order("created_at", { ascending: false })
          .limit(20),
        db
          .from("reward_offer_terms")
          .select(
            "id,version_number,collection_window,cancellation_terms,exchange_rules,hold_duration",
          )
          .eq("status", "approved")
          .is("benefit_item_id", null)
          .order("version_number", { ascending: false }),
      ])
    : [];
  if ([mr, rr, pr, tr].some((r) => r?.error))
    throw Error("Inventory history unavailable");
  const previousTermsId = v?.reward_items.offer_terms_id;
  const approvedTerms = tr?.data ?? [];
  const itemPublished = v?.reward_items.status === "published";
  const publicationTerms = itemPublished
    ? approvedTerms.filter((term) => term.id === previousTermsId)
    : approvedTerms;
  const rollover =
    itemPublished &&
    previousTermsId &&
    !publicationTerms.length &&
    approvedTerms.length === 1
      ? approvedTerms[0]
      : null;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <Link href="/rewards" className="underline">
        Rewards
      </Link>
      <h1 className="text-3xl font-bold">Merchandise inventory</h1>
      <p>
        Proposed quantities are separate from received stock. Damaged units
        remain quarantined. Available = received − reserved − fulfilled −
        quarantined.
      </p>
      <Link href={inventoryDraftHref(p)} className="underline">
        Draft new merchandise
      </Link>
      <section className="space-y-4 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">
          Programme-wide merchandise offer terms
        </h2>
        <p className="text-sm text-muted-foreground">
          Publishing merchandise requires an approved programme-wide terms
          version (drafted by one staff member and approved by a second
          independent reviewer).
        </p>
        {latestApprovedTerms.length > 0 ? (
          <p className="text-sm font-medium">
            Approved version(s):{" "}
            {latestApprovedTerms
              .map((t) => `v${t.version_number} (${t.collection_window})`)
              .join(", ")}
          </p>
        ) : (
          <p className="text-sm text-amber-800">
            No approved programme-wide terms yet. Draft and approve a version
            below before publishing merchandise.
          </p>
        )}
        {draftTerms.map((term) => (
          <div key={term.id} className="space-y-2 rounded border p-4">
            <p className="text-sm font-semibold">
              Draft v{term.version_number} · Collection:{" "}
              {term.collection_window}
            </p>
            <p className="text-xs text-muted-foreground">
              Cancellation: {term.cancellation_terms} · Exchange:{" "}
              {term.exchange_rules}
            </p>
            {term.drafted_by === user.id ? (
              <p className="text-xs text-muted-foreground">
                You drafted this version. An independent finance lead or
                governance reviewer must approve it.
              </p>
            ) : access.approveTerms ? (
              <InventoryForm
                key={`approve-terms-${term.id}`}
                base={{ op: "approve_terms", termsId: term.id }}
                fields={[]}
                label={`Approve terms v${term.version_number} (2-Person Rule)`}
                consent="I reviewed these programme-wide merchandise offer terms."
                returnTo={href()}
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                Awaiting finance lead or governance approval.
              </p>
            )}
          </div>
        ))}
        <InventoryForm
          key={`draft-terms-${draftTerms.length}-${latestApprovedTerms.length}`}
          base={{ op: "draft_terms", termsId: crypto.randomUUID() }}
          fields={[
            {
              name: "holdHours",
              label: "Reservation hold duration (hours)",
              type: "number",
              required: true,
              min: 1,
              max: 596523,
            },
            {
              name: "collection",
              label: "Collection window",
              type: "text",
              required: true,
              maxLength: 2000,
            },
            {
              name: "cancellation",
              label: "Cancellation terms",
              type: "textarea",
              required: true,
              maxLength: 2000,
            },
            {
              name: "exchange",
              label: "Exchange rules",
              type: "textarea",
              required: true,
              maxLength: 2000,
            },
          ]}
          label="Draft merchandise offer terms"
          consent="I confirm these draft terms are ready for independent review."
          returnTo={href()}
        />
      </section>
      <section className="space-y-2">
        <h2 className="text-xl font-semibold">SKUs and variants</h2>
        {!variants?.length && <p>No variants on this page.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {variants?.slice(0, 50).map((row) => (
            <li key={row.id} className="rounded border p-3">
              <Link className="underline" href={href({ variant: row.id })}>
                {row.reward_items.name} · {row.sku} · {row.label}
              </Link>
              <span className="ml-2">{row.status}</span>
            </li>
          ))}
        </ul>
        {(variants?.length ?? 0) > 50 && (
          <Link className="underline" href={href({ after: variants![49].sku })}>
            Next 50 variants
          </Link>
        )}
        {p.after && (
          <Link className="ml-4 underline" href={href({ after: undefined })}>
            First variant page
          </Link>
        )}
      </section>
      {v && (
        <section className="space-y-5 rounded-xl border p-5">
          <h2 className="text-2xl font-semibold">
            {v.reward_items.name} · {v.sku} · {v.label}
          </h2>
          {v.reconciliation_blocked && (
            <p role="alert">
              Physical count mismatch: new reservations and handover are
              suspended. Existing holds remain active.
            </p>
          )}
          <Link
            className="underline"
            href={`/rewards/inventory/reconcile?variant=${v.id}`}
          >
            Physical counts &amp; stock exceptions
          </Link>
          <p>
            Status: {v.status} · Price:{" "}
            {v.vc_price === null ? "unknown" : `${v.vc_price} VC`}
          </p>
          {totals?.[0] && (
            <p>
              All variants for this item: received {totals[0].received} ·
              reserved {totals[0].reserved} · fulfilled {totals[0].fulfilled} ·
              quarantined {totals[0].quarantined} · available{" "}
              {totals[0].available}. Selected variant counters:
            </p>
          )}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Received", v.received_qty],
              ["Reserved", v.reserved_qty],
              ["Fulfilled", v.fulfilled_qty],
              ["Quarantined", v.quarantined_qty],
              ["Available", v.available_qty],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className="text-xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {v.status !== "retired" && v.reward_items.status !== "retired" && (
            <nav className="flex flex-wrap gap-4">
              <Link
                className="underline"
                href={inventoryDraftHref(p, v.item_id)}
              >
                Add draft variant
              </Link>
              <Link
                className="underline"
                href={inventoryRecordHref(p, v.id, "plan")}
              >
                Record proposal
              </Link>
              {access.receive && (
                <Link
                  className="underline"
                  href={inventoryRecordHref(p, v.id, "delivery")}
                >
                  Record delivery and QC
                </Link>
              )}
            </nav>
          )}
          {(v.status === "draft" || v.status === "confirmed") && (
            <InventoryForm
              key={`price-${v.id}-${v.vc_price}`}
              base={{ op: "price", variantId: v.id }}
              fields={[
                {
                  name: "price",
                  label: "Positive VC price",
                  type: "number",
                  required: true,
                },
              ]}
              label="Set VC price"
              returnTo={href()}
            />
          )}
          {v.status !== "retired" && v.reward_items.status !== "retired" && (
            <section className="space-y-3">
              <h3 className="font-semibold">Publication terms</h3>
              {!tr?.data?.length && (
                <p>No approved terms. Publication remains blocked.</p>
              )}
              {tr?.data?.map((t) => (
                <article key={t.id} className="rounded border p-3">
                  <h4 className="font-semibold">Version {t.version_number}</h4>
                  <p>Hold duration: {String(t.hold_duration)}</p>
                  <p>Collection: {t.collection_window}</p>
                  <p>Cancellation: {t.cancellation_terms}</p>
                  <p>Exchange: {t.exchange_rules}</p>
                </article>
              ))}
              {rollover && previousTermsId ? (
                <>
                  <p>
                    Update this item to the approved terms before publishing
                    another size. The change applies to new reservations for
                    every size. Existing reservations keep their recorded terms.
                    {v.reconciliation_blocked &&
                      " This size remains suspended until its physical count is reconciled."}
                  </p>
                  <InventoryForm
                    key={`rollover-${v.item_id}-${previousTermsId}-${rollover.id}`}
                    base={{
                      op: "rollover_terms",
                      itemId: v.item_id,
                      previousTermsId,
                      termsId: rollover.id,
                    }}
                    fields={[]}
                    label={`Move item to terms version ${rollover.version_number}`}
                    consent="I reviewed these terms for all sizes of this item."
                    returnTo={href()}
                  />
                </>
              ) : v.status !== "published" &&
                !v.reconciliation_blocked &&
                publicationTerms.length > 0 ? (
                v.vc_price === null ? (
                  <p>Set a VC price before publishing this variant.</p>
                ) : (
                  <InventoryForm
                    key={`publish-${v.id}-${v.vc_price}-${publicationTerms.map((t) => t.id).join(",")}`}
                    base={{
                      op: "publish",
                      variantId: v.id,
                      expectedPrice: v.vc_price,
                    }}
                    fields={[
                      {
                        name: "termsId",
                        label: "Approved terms version",
                        type: "select",
                        required: true,
                        options: publicationTerms.map((t) => ({
                          value: t.id,
                          label: `Version ${t.version_number}`,
                        })),
                      },
                    ]}
                    label="Publish this variant"
                    consent={`I reviewed the terms, checked stock and the price of ${v.vc_price} VC for this variant.`}
                    returnTo={href()}
                  />
                )
              ) : null}
            </section>
          )}
          <section className="space-y-3">
            <h3 className="text-xl font-semibold">
              Delivery and independent checks
            </h3>
            <p>
              Receipt records are ordered by receipt ID. Confirmed counts and
              decisions remain in history.
            </p>
            {!rr?.data?.length && <p>No receipt records on this page.</p>}
            {rr?.data?.slice(0, 50).map((r) => (
              <article className="space-y-3 rounded border p-4" key={r.id}>
                <h4 className="font-semibold">
                  Receipt {r.id} · {r.status}
                </h4>
                <p>
                  Received: {r.received_at} · Delivered {r.quantity_delivered} ·
                  Accepted {r.quantity_accepted} · Damaged {r.quantity_damaged}{" "}
                  · Unaccepted{" "}
                  {r.quantity_delivered -
                    r.quantity_accepted -
                    r.quantity_damaged}
                </p>
                <p>Inspection: {r.inspection_notes}</p>
                {r.status === "pending_check" ? (
                  access.receive && r.received_by !== user.id ? (
                    <InventoryForm
                      key={JSON.stringify(r)}
                      base={{ op: "check", receiptId: r.id }}
                      fields={[
                        {
                          name: "confirm",
                          label: "Independent decision",
                          type: "select",
                          required: true,
                          options: [
                            {
                              value: "true",
                              label: "Confirm inspected quantities",
                            },
                            { value: "false", label: "Reject this receipt" },
                          ],
                        },
                        {
                          name: "notes",
                          label: "Independent check notes",
                          type: "textarea",
                          required: true,
                          maxLength: 2000,
                        },
                      ]}
                      label="Record independent check"
                      consent="I independently checked the delivery, accepted units and damaged units. I am not the receiver."
                      returnTo={href()}
                    />
                  ) : (
                    <p>
                      Waiting for a different global rewards custodian to check
                      this receipt.
                    </p>
                  )
                ) : (
                  <p>
                    Checked: {r.checked_at} · {r.check_notes}
                  </p>
                )}
              </article>
            ))}
            {(rr?.data?.length ?? 0) > 50 && (
              <Link
                className="underline"
                href={href({ receipts: rr!.data![49].id })}
              >
                Next 50 receipts
              </Link>
            )}
            {p.receipts && (
              <Link
                className="ml-4 underline"
                href={href({ receipts: undefined })}
              >
                First receipt page
              </Link>
            )}
          </section>
          <section>
            <h3 className="text-xl font-semibold">
              Latest 20 proposals — no stock added
            </h3>
            {!pr?.data?.length && <p>No proposals.</p>}
            <ul>
              {pr?.data?.map((plan) => (
                <li key={plan.id} className="border-b py-3">
                  {plan.created_at} · Quantity {plan.proposed_quantity} · Unit
                  cost {plan.proposed_unit_cost ?? "unknown"} · {plan.notes}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="text-xl font-semibold">Stock movement history</h3>
            {!mr?.data?.length && <p>No movements on this page.</p>}
            <ul>
              {mr?.data?.slice(0, 50).map((m) => (
                <li key={m.id} className="border-b py-3">
                  #{m.id} · {m.created_at} · {m.movement} · {m.quantity} units
                  {m.receipt_id ? ` · Receipt ${m.receipt_id}` : ""}
                </li>
              ))}
            </ul>
            {(mr?.data?.length ?? 0) > 50 && (
              <Link
                className="underline"
                href={href({ before: String(mr!.data![49].id) })}
              >
                Older 50 movements
              </Link>
            )}
            {p.before && (
              <Link
                className="ml-4 underline"
                href={href({ before: undefined })}
              >
                Latest movements
              </Link>
            )}
          </section>
        </section>
      )}
    </main>
  );
}
