import { z } from "zod";
const id = z.uuid();
const qty = z.number().int().min(0).max(2147483647);
const price = qty.min(1);
const notes = z.string().trim().min(1).max(2000);
export const inventoryInput = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("new_item"),
    requestId: id,
    sku: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().max(4000).optional(),
    price: price.optional(),
  }),
  z.strictObject({
    op: z.literal("add_variant"),
    requestId: id,
    itemId: id,
    sku: z.string().trim().min(1).max(64),
    label: z.string().trim().min(1).max(100),
    price: price.optional(),
  }),
  z.strictObject({
    op: z.literal("plan"),
    requestId: id,
    variantId: id,
    quantity: qty,
    unitCost: z
      .number()
      .finite()
      .min(0)
      .max(9999999999.99)
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.0001)
      .optional(),
    notes: z.string().trim().max(2000).optional(),
  }),
  z
    .strictObject({
      op: z.literal("delivery"),
      requestId: id,
      variantId: id,
      delivered: qty,
      accepted: qty,
      damaged: qty,
      notes,
    })
    .refine((v) => v.accepted + v.damaged <= v.delivered),
  z.strictObject({ op: z.literal("price"), variantId: id, price }),
  z.strictObject({
    op: z.literal("publish"),
    variantId: id,
    termsId: id,
    expectedPrice: price,
    reviewed: z.literal(true),
  }),
  z
    .strictObject({
      op: z.literal("rollover_terms"),
      itemId: id,
      previousTermsId: id,
      termsId: id,
      reviewed: z.literal(true),
    })
    .refine((value) => value.previousTermsId !== value.termsId),
  z.strictObject({
    op: z.literal("check"),
    receiptId: id,
    confirm: z.boolean(),
    notes,
    reviewed: z.literal(true),
  }),
  z.strictObject({
    op: z.literal("draft_terms"),
    termsId: id,
    holdHours: z.number().int().min(1).max(596523),
    collection: notes,
    cancellation: notes,
    exchange: notes,
    reviewed: z.literal(true),
  }),
  z.strictObject({
    op: z.literal("approve_terms"),
    termsId: id,
    reviewed: z.literal(true),
  }),
]);
export type InventoryInput = z.infer<typeof inventoryInput>;
export type InventoryResult =
  { ok: true; variantId?: string } | { ok: false; message: string };

export const movementId = z
  .string()
  .regex(/^[1-9][0-9]{0,18}$/)
  .refine(
    (v) =>
      /^[1-9][0-9]{0,18}$/.test(v) &&
      BigInt(v) <= BigInt("9223372036854775807"),
  );
export const inventoryQuerySchema = z.strictObject({
  variant: id.optional(),
  after: z.string().min(1).max(64).optional(),
  before: movementId.optional(),
  receipts: id.optional(),
});
export const inventoryDraftQuerySchema = inventoryQuerySchema.extend({
  item: id.optional(),
  request: id.optional(),
});
export const inventoryRecordQuerySchema = inventoryQuerySchema.extend({
  variant: id,
  kind: z.enum(["plan", "delivery"]),
  request: id.optional(),
});
export type InventoryQuery = z.infer<typeof inventoryQuerySchema>;
