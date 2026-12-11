import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect, notFound } from "next/navigation";
import { inventoryContext } from "@/features/rewards/queries/inventory-context";
import {
  InventoryForm,
  type InventoryField,
} from "@/features/rewards/components/inventory-form";
import { inventoryRecordQuerySchema } from "../types/inventory";
import {
  inventoryHref,
  inventoryRecordHref,
  inventoryWorkspaceQuery,
} from "../utils/inventory";
export default async function RecordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  const { db, access } = await inventoryContext("record", input);
  const parsed = inventoryRecordQuerySchema.safeParse(input);
  if (!parsed.success) notFound();
  const p = parsed.data;
  if (p.kind === "delivery" && !access.receive) redirect("/access-denied");
  const returnTo = inventoryHref(inventoryWorkspaceQuery(p));
  if (!p.request)
    redirect(inventoryRecordHref(p, p.variant, p.kind, randomUUID()));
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
      <Link href={returnTo} className="underline">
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
        returnTo={returnTo}
      />
    </main>
  );
}
