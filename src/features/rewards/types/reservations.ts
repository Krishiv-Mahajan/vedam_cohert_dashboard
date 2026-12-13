import { z } from "zod";
import type { Database } from "@/types/database";
import { catalogueCursor } from "./catalogue";
const uuid = z.string().uuid();
export const reservationSnapshotSchema = z
  .object({
    item: z.string().min(1).max(500),
    variant: z.string().min(1).max(500),
    vc_price: z.number().int().positive().max(2147483647),
    terms_version: z.number().int().positive().max(2147483647),
    hold_duration: z.string().min(1).max(128),
    collection_window: z.string().min(1).max(10000),
    cancellation_terms: z.string().min(1).max(10000),
    exchange_rules: z.string().min(1).max(10000),
  })
  .strict();
export type ReservationSnapshot = z.infer<typeof reservationSnapshotSchema>;
export const reserveInputSchema = z
  .object({
    variantId: uuid,
    requestId: uuid,
    expectedSnapshot: reservationSnapshotSchema,
    acceptedTerms: z.literal(true),
  })
  .strict();
export const reviewQuerySchema = z
  .object({ item: uuid, variant: uuid, request: uuid.optional() })
  .strict();
export const reservationsQuerySchema = z
  .object({
    before: z
      .string()
      .max(128)
      .refine((v) => catalogueCursor(v).success)
      .optional(),
    reservation: uuid.optional(),
    request: uuid.optional(),
  })
  .strict()
  .refine((v) => !(v.reservation && v.request));
export type ReserveResult =
  | { ok: true; reservationId: string }
  | {
      ok: false;
      code:
        | "invalid"
        | "unauthenticated"
        | "forbidden"
        | "changed"
        | "sold_out"
        | "insufficient_vc"
        | "policy_blocked"
        | "unavailable"
        | "uncertain";
      message: string;
    };
export type ReservationRecord = Pick<
  Database["public"]["Tables"]["reward_reservations"]["Row"],
  | "id"
  | "request_id"
  | "variant_id"
  | "vc_price"
  | "terms_snapshot"
  | "status"
  | "expires_at"
  | "created_at"
  | "closed_at"
  | "close_reason"
>;
export type ReservationHold = Pick<
  Database["public"]["Tables"]["vc_holds"]["Row"],
  "reservation_id" | "amount" | "status"
>;
export type ReservationsResult =
  | {
      ok: true;
      data: {
        rows: ReservationRecord[];
        detail: ReservationRecord | null;
        detailMissing: boolean;
        holds: ReservationHold[];
        nextCursor: string | null;
        availableVc: number | null;
        query: z.infer<typeof reservationsQuerySchema>;
      };
    }
  | {
      ok: false;
      code: "unauthenticated" | "forbidden" | "invalid" | "unavailable";
      message: string;
    };
