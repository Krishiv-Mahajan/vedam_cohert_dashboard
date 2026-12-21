import { z } from "zod";
import type { Database } from "@/types/database";

export const CATALOGUE_PAGE_SIZE = 24;
export const CATALOGUE_VARIANT_PAGE_SIZE = 25;
const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const position = z.object({ at: z.iso.datetime({ offset: true }), id: uuid });
export function catalogueCursor(value: string) {
  const [at, id, extra] = value.split("~");
  return extra === undefined
    ? position.safeParse({ at, id })
    : position.safeParse({});
}
const cursor = z
  .string()
  .max(128)
  .refine((v) => catalogueCursor(v).success, "Invalid catalogue cursor");
export const catalogueQuerySchema = z
  .object({
    q: z.string().trim().max(100).default(""),
    kind: z.enum(["all", "merchandise", "benefit"]).default("all"),
    before: cursor.optional(),
    item: uuid.optional(),
    variant: uuid.optional(),
    variantsBefore: cursor.optional(),
  })
  .strict()
  .refine(
    (v) => v.item || (!v.variant && !v.variantsBefore),
    "Select an item before an option",
  );
export type CatalogueQuery = z.infer<typeof catalogueQuerySchema>;
export type CatalogueItem = Pick<
  Database["public"]["Tables"]["reward_items"]["Row"],
  | "id"
  | "name"
  | "description"
  | "kind"
  | "status"
  | "created_at"
  | "offer_terms_id"
> & { providerConfirmed: boolean };
export type CatalogueVariant = Pick<
  Database["public"]["Tables"]["reward_variants"]["Row"],
  | "id"
  | "item_id"
  | "sku"
  | "label"
  | "vc_price"
  | "status"
  | "available_qty"
  | "created_at"
>;
export type CatalogueTerms = Pick<
  Database["public"]["Tables"]["reward_offer_terms"]["Row"],
  | "id"
  | "version_number"
  | "status"
  | "collection_window"
  | "cancellation_terms"
  | "exchange_rules"
> & { hold_duration: string };
export type CatalogueDetail = {
  item: CatalogueItem;
  variants: CatalogueVariant[];
  nextCursor: string | null;
  selectedVariant: CatalogueVariant | null;
  variantUnavailable: boolean;
  terms: CatalogueTerms | null;
};
export type CatalogueData = {
  query: CatalogueQuery;
  items: CatalogueItem[];
  nextCursor: string | null;
  availableVc: number | null;
  detail: CatalogueDetail | null;
  itemUnavailable: boolean;
};
export type CatalogueResult =
  | { ok: true; data: CatalogueData }
  | {
      ok: false;
      code: "unauthenticated" | "forbidden" | "invalid_query" | "unavailable";
      message: string;
    };
