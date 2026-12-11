import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect, notFound } from "next/navigation";
import { inventoryContext } from "@/features/rewards/queries/inventory-context";
import {
  InventoryForm,
  type InventoryField,
} from "@/features/rewards/components/inventory-form";
import { inventoryDraftQuerySchema } from "../types/inventory";
import {
  inventoryHref,
  inventoryDraftHref,
  inventoryWorkspaceQuery,
} from "../utils/inventory";
export default async function DraftPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const input = await searchParams;
  const { db } = await inventoryContext("draft", input);
  const parsed = inventoryDraftQuerySchema.safeParse(input);
  if (!parsed.success) notFound();
  const p = parsed.data;
  const item = p.item;
  const returnTo = inventoryHref(inventoryWorkspaceQuery(p));
  if (!p.request) redirect(inventoryDraftHref(p, item, randomUUID()));
  let name = "New merchandise item";
  if (item) {
    const { data, error } = await db
      .from("reward_items")
      .select("name")
      .eq("id", item)
      .eq("kind", "merchandise")
      .neq("status", "retired")
      .maybeSingle();
    if (error) throw Error("Inventory unavailable");
    if (!data) notFound();
    name = `Add variant to ${data.name}`;
  }
  const fields: InventoryField[] = [
    ...(!item
      ? [
          {
            name: "name",
            label: "Item name",
            type: "text" as const,
            required: true,
            maxLength: 200,
          },
          {
            name: "description",
            label: "Description",
            type: "textarea" as const,
            maxLength: 4000,
          },
        ]
      : []),
    {
      name: "sku",
      label: "Unique SKU",
      type: "text",
      required: true,
      maxLength: 64,
    },
    {
      name: "label",
      label: "Variant / size",
      type: "text",
      required: true,
      maxLength: 100,
    },
    {
      name: "price",
      label: "VC price (leave blank if unknown)",
      type: "number",
    },
  ];
  return (
    <main className="mx-auto max-w-2xl space-y-5 p-6">
      <Link href={returnTo} className="underline">
        Inventory
      </Link>
      <h1 className="text-2xl font-bold">{name}</h1>
      <p>
        Drafts add no available stock. Prices must be positive before
        publication. Keep this request URL when retrying.
      </p>
      <InventoryForm
        base={{
          op: item ? "add_variant" : "new_item",
          requestId: p.request,
          ...(item ? { itemId: item } : {}),
        }}
        fields={fields}
        label="Save draft"
        returnTo={returnTo}
      />
    </main>
  );
}
