import { catalogueCursor } from "./catalogue";
import { z } from "zod";
const id = z.uuid();
const qty = z.number().int().min(0).max(2147483647);
export const stockSnapshotSchema = z.strictObject({
  received_qty: qty,
  reserved_qty: qty,
  fulfilled_qty: qty,
  quarantined_qty: qty,
});
const notes = z.string().trim().min(1).max(2000);
export const reconciliationInput = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("count"),
    requestId: id,
    variantId: id,
    observed: qty,
    notes,
    expectedSnapshot: stockSnapshotSchema,
    supersedesId: id.optional(),
  }),
  z
    .strictObject({
      op: z.literal("adjustment"),
      requestId: id,
      variantId: id,
      kind: z.enum([
        "quarantine",
        "release_quarantine",
        "write_off_quarantined",
        "count_correction",
      ]),
      quantity: z
        .number()
        .int()
        .min(-2147483647)
        .max(2147483647)
        .refine((v) => v !== 0),
      notes,
      expectedSnapshot: stockSnapshotSchema,
      countId: id.optional(),
    })
    .refine(
      (v) =>
        (v.kind === "count_correction" && !!v.countId) ||
        (v.kind !== "count_correction" && v.quantity > 0),
    ),
  z.strictObject({
    op: z.literal("stock_check"),
    adjustmentId: id,
    confirm: z.boolean(),
    notes,
    reviewed: z.literal(true),
  }),
  z.strictObject({
    op: z.literal("count_check"),
    countId: id,
    notes,
    reviewed: z.literal(true),
  }),
]);
export type StockSnapshot = z.infer<typeof stockSnapshotSchema>;
export function stockSnapshot(row: StockSnapshot): StockSnapshot {
  return {
    received_qty: row.received_qty,
    reserved_qty: row.reserved_qty,
    fulfilled_qty: row.fulfilled_qty,
    quarantined_qty: row.quarantined_qty,
  };
}

export const reconciliationQuery = z.strictObject({
  variant: id,
  countsBefore: z
    .string()
    .max(128)
    .refine((value) => catalogueCursor(value).success)
    .optional(),
  adjustmentsBefore: z
    .string()
    .max(128)
    .refine((value) => catalogueCursor(value).success)
    .optional(),
});

export type ReconciliationQuery = z.infer<typeof reconciliationQuery>;
export const reconciliationRecordQuery = reconciliationQuery.extend({
  kind: z.enum(["count", "adjustment"]),
  request: id.optional(),
});
