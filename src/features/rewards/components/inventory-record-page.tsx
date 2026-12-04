import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { inventoryContext } from "@/features/rewards/queries/inventory-context";
import {
  InventoryForm,
  type InventoryField,
} from "@/features/rewards/components/inventory-form";
export default async function RecordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const p = await searchParams;
  const { db, access } = await inventoryContext("record", p);
  if (
    !z.uuid().safeParse(p.variant).success ||
    typeof p.variant !== "string" ||
    (p.kind !== "plan" && p.kind !== "delivery")
  )
    notFound();
  if (p.kind === "delivery" && !access.receive) redirect("/access-denied");
  if (!p.request)
    redirect(
      `/rewards/inventory/record?variant=${p.variant}&kind=${p.kind}&request=${randomUUID()}`,
    );
  if (!z.uuid().safeParse(p.request).success || typeof p.request !== "string")
    notFound();
  const { data: v, error } = await db
    .from("reward_variants")
    .select("id,sku,label,reward_items!inner(kind,status)")
    .eq("id", p.variant)
    .eq("reward_items.kind", "merchandise")
    .neq("reward_items.status", "retired")
    .neq("status", "retired")
    .maybeSingle();
  if (error) throw Error("Inventory unavailable");
  if (!v) notFound();
  const fields: InventoryField[] =
    p.kind === "plan"
      ? [
          {
            name: "quantity",
            label: "Proposed quantity",
            type: "number",
            required: true,
          },
          {
            name: "unitCost",
            label: "Proposed unit cost",
            type: "number",
            step: "0.01",
            max: 9999999999.99,
          },
          {
            name: "notes",
            label: "Planning notes",
            type: "textarea",
            maxLength: 2000,
          },
        ]
      : [
          {
            name: "delivered",
            label: "Delivered quantity",
            type: "number",
            required: true,
          },
          {
            name: "accepted",
            label: "Accepted quantity",
            type: "number",
            required: true,
          },
          {
            name: "damaged",
            label: "Damaged quantity to quarantine",
            type: "number",
            required: true,
          },
          {
            name: "notes",
            label: "Quality inspection and unaccepted-unit notes",
            type: "textarea",
            required: true,
            maxLength: 2000,
          },
        ];
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-6">
      <Link href={`/rewards/inventory?variant=${v.id}`} className="underline">
        Inventory
      </Link>
      <h1 className="text-2xl font-bold">
        {p.kind === "plan" ? "Inventory proposal" : "Delivery inspection"}:{" "}
        {v.sku} · {v.label}
      </h1>
      <p>
        {p.kind === "plan"
          ? "Proposals do not increase received or available stock."
          : "Accepted + damaged must not exceed delivered. Remaining units add no stock. This delivery stays unavailable until another custodian independently checks it."}{" "}
        Keep this request URL for retries.
      </p>
      <InventoryForm
        base={{ op: p.kind, requestId: p.request, variantId: v.id }}
        fields={fields}
        label={p.kind === "plan" ? "Record proposal" : "Record delivery"}
        returnTo={`/rewards/inventory?variant=${v.id}`}
      />
    </main>
  );
}
