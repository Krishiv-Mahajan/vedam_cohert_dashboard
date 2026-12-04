import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect, notFound } from "next/navigation";
import { z } from "zod";
import { inventoryContext } from "@/features/rewards/queries/inventory-context";
import {
  InventoryForm,
  type InventoryField,
} from "@/features/rewards/components/inventory-form";
export default async function DraftPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const p = await searchParams;
  const { db } = await inventoryContext("draft", p);
  if (p.item !== undefined && !z.uuid().safeParse(p.item).success) notFound();
  const item = typeof p.item === "string" ? p.item : undefined;
  if (!p.request)
    redirect(
      `/rewards/inventory/draft?request=${randomUUID()}${item ? `&item=${item}` : ""}`,
    );
  if (!z.uuid().safeParse(p.request).success || typeof p.request !== "string")
    notFound();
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
      <Link href="/rewards/inventory" className="underline">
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
      />
    </main>
  );
}
