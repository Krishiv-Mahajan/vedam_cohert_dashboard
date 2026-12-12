import { z } from "zod";
import type { Database } from "@/types/database";
import type { ReservationRecord } from "./reservations";
import { catalogueCursor } from "./catalogue";
const uuid = z.string().uuid();
const reason = z.string().trim().min(1).max(1000);
export const lifecycleCommandSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("ready"), reservationId: uuid }).strict(),
  z
    .object({
      operation: z.literal("fulfill"),
      reservationId: uuid,
      verifiedVariantId: uuid,
      verificationNote: reason,
      memberAcknowledged: z.literal(true),
    })
    .strict(),
  z
    .object({ operation: z.literal("cancel"), reservationId: uuid, reason })
    .strict(),
  z
    .object({ operation: z.literal("expire"), reservationId: uuid, reason })
    .strict(),
  z
    .object({ operation: z.literal("fail"), reservationId: uuid, reason })
    .strict(),
  z
    .object({
      operation: z.literal("substitute"),
      reservationId: uuid,
      substituteVariantId: uuid,
      expectedConsentVersion: z.number().int().min(0).max(2147483647),
      memberAgreed: z.literal(true),
    })
    .strict(),
]);
export type LifecycleCommand = z.infer<typeof lifecycleCommandSchema>;
const cursor = z
  .string()
  .max(128)
  .refine((value) => catalogueCursor(value).success);
export const fulfillmentQuerySchema = z
  .object({
    state: z.enum(["open", "overdue", "closed"]).default("open"),
    before: cursor.optional(),
    reservation: uuid.optional(),
  })
  .strict();
export const memberLifecycleQuerySchema = z
  .object({ reservation: uuid, variantsBefore: cursor.optional() })
  .strict();
export type LifecycleRecord = ReservationRecord &
  Pick<
    Database["public"]["Tables"]["reward_reservations"]["Row"],
    | "ready_at"
    | "substitute_variant_id"
    | "substitute_agreed_at"
    | "substitute_consent_version"
    | "fulfilled_variant_id"
    | "fulfilled_at"
    | "member_acknowledged_at"
  >;
export type LifecycleHold = Pick<
  Database["public"]["Tables"]["vc_holds"]["Row"],
  "amount" | "status" | "reservation_id" | "debit_transaction_id"
>;
export type FulfillmentOption = { reconciliation_blocked?: boolean } & Pick<
  Database["public"]["Tables"]["reward_variants"]["Row"],
  "id" | "item_id" | "sku" | "label" | "status" | "available_qty" | "created_at"
>;
export type LifecycleDetail = {
  stockSuspended?: boolean;
  originalStockSuspended?: boolean;
  row: LifecycleRecord;
  hold: LifecycleHold | null;
  original: FulfillmentOption | null;
  agreedOption: FulfillmentOption | null;
  fulfilledOption: FulfillmentOption | null;
  options: FulfillmentOption[];
  nextVariantCursor: string | null;
  isOwn: boolean;
  deadlinePassed: boolean;
  memberReference?: string;
};
export type LifecycleFailure = {
  ok: false;
  code:
    | "invalid"
    | "unauthenticated"
    | "forbidden"
    | "not_found"
    | "changed"
    | "expired"
    | "hold_invalid"
    | "substitute_unavailable"
    | "unavailable"
    | "uncertain";
  message: string;
};
export type LifecycleActionResult =
  { ok: true; debitId?: string } | LifecycleFailure;
export type LifecycleDetailResult =
  { ok: true; data: LifecycleDetail } | LifecycleFailure;
export type FulfillmentResult =
  | {
      ok: true;
      data: {
        rows: Array<LifecycleRecord & { user_id: string }>;
        detail: LifecycleDetail | null;
        detailMissing: boolean;
        nextCursor: string | null;
        query: z.infer<typeof fulfillmentQuerySchema>;
      };
    }
  | LifecycleFailure;
