import { z } from "zod";
import type { Database } from "@/types/database";
import { reserveInputSchema } from "./reservations";

export type RewardItemStatus =
  Database["public"]["Enums"]["reward_item_status"];
export type RewardVariantStatus =
  Database["public"]["Enums"]["reward_variant_status"];
export type ReservationStatus =
  Database["public"]["Enums"]["reservation_status"];
export type OfferTermsStatus =
  Database["public"]["Enums"]["offer_terms_status"];

const uuidSchema = z
  .string()
  .regex(
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/,
    "Invalid UUID format",
  );

// ---------------------------------------------------------------------------
// Zod Validation Schemas
// ---------------------------------------------------------------------------

export const ProposeFutureBenefitSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Benefit name is required")
    .max(200, "Benefit name cannot exceed 200 characters"),
  description: z
    .string()
    .trim()
    .max(2000, "Description cannot exceed 2000 characters")
    .optional()
    .nullable(),
  sku: z
    .string()
    .trim()
    .min(1, "SKU is required")
    .max(64, "SKU cannot exceed 64 characters")
    .regex(
      /^[A-Za-z0-9_-]+$/,
      "SKU must contain only letters, numbers, hyphens, and underscores",
    ),
  label: z
    .string()
    .trim()
    .min(1, "Variant label is required")
    .max(100, "Variant label cannot exceed 100 characters"),
  vcPrice: z
    .number()
    .int("VC price must be a whole number")
    .positive("VC price must be greater than zero"),
  notes: z
    .string()
    .trim()
    .max(2000, "Notes cannot exceed 2000 characters")
    .optional()
    .nullable(),
});

export type ProposeFutureBenefitInput = z.infer<
  typeof ProposeFutureBenefitSchema
>;

export const ConfirmFutureBenefitSchema = z.object({
  itemId: uuidSchema,
  variantId: uuidSchema,
  allotmentQty: z
    .number()
    .int("Allotment must be a whole number")
    .positive("Confirmed allotment must be at least 1 pass"),
  notes: z
    .string()
    .trim()
    .min(3, "Substantive provider verification notes required (min 3 chars)")
    .max(2000, "Notes cannot exceed 2000 characters"),
});

export type ConfirmFutureBenefitInput = z.infer<
  typeof ConfirmFutureBenefitSchema
>;

export const PublishFutureBenefitSchema = z.strictObject({
  itemId: uuidSchema,
  offerTermsId: uuidSchema,
  expectedOptions: z
    .record(
      uuidSchema,
      z.strictObject({
        sku: z.string().trim().min(1),
        label: z.string().trim().min(1),
        vc_price: z.number().int().positive().max(2147483647),
        available_qty: z.number().int().positive().max(2147483647),
      }),
    )
    .refine((options) => Object.keys(options).length > 0),
});

export type PublishFutureBenefitInput = z.infer<
  typeof PublishFutureBenefitSchema
>;

export const BenefitPublicationSchema = z.union([
  z.strictObject({
    itemId: uuidSchema,
    offerTermsId: uuidSchema,
    previousTermsId: uuidSchema,
  }),
  PublishFutureBenefitSchema,
]);
export type BenefitPublicationInput = z.infer<typeof BenefitPublicationSchema>;

export const ReserveBenefitSchema = reserveInputSchema;

export type ReserveBenefitInput = z.infer<typeof ReserveBenefitSchema>;

export const ProviderFailureRefundSchema = z.object({
  reservationId: uuidSchema,
  expectedStatus: z.enum(["reserved", "ready_for_collection", "fulfilled"]),
  scope: z.enum(["reservation", "event"]).optional(),
  reason: z
    .string()
    .trim()
    .min(5, "Traceable refund requires explanation (min 5 chars)")
    .max(982, "Reason cannot exceed 982 characters"),
});

export type ProviderFailureRefundInput = z.infer<
  typeof ProviderFailureRefundSchema
>;

// ---------------------------------------------------------------------------
// Domain Models
// ---------------------------------------------------------------------------

export interface BenefitVariantItem {
  id: string;
  itemId: string;
  sku: string;
  label: string;
  vcPrice: number | null;
  status: RewardVariantStatus;
  receivedQty: number;
  reservedQty: number;
  fulfilledQty: number;
  quarantinedQty: number;
  availableQty: number;
  createdAt: string;
}

export interface BenefitOfferTerms {
  id: string;
  benefitItemId?: string | null;
  draftedById?: string | null;
  versionNumber: number;
  status: OfferTermsStatus;
  holdDuration: string;
  collectionWindow: string | null;
  cancellationTerms: string;
  exchangeRules: string | null;
  draftedByName: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
}

export interface FutureBenefitItem {
  id: string;
  name: string;
  description: string | null;
  kind: "benefit";
  status: RewardItemStatus;
  offerTermsId: string | null;
  terms: BenefitOfferTerms | null;
  providerConfirmedBy: string | null;
  providerConfirmedByName: string | null;
  providerConfirmedAt: string | null;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  variants: BenefitVariantItem[];
}

export interface BenefitReservationItem {
  id: string;
  requestId: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  walletId: string;
  variantId: string;
  variantLabel: string;
  variantSku: string | null;
  issuedVariant: {
    id: string;
    label: string | null;
    sku: string | null;
  } | null;
  fulfilledBy: string | null;
  itemName: string;
  vcPrice: number;
  status: ReservationStatus;
  expiresAt: string;
  readyAt: string | null;
  fulfilledAt: string | null;
  closedAt: string | null;
  closeReason: string | null;
  refundTransactionId: string | null;
  createdAt: string;
}

export interface MemberWalletBalance {
  walletId: string;
  vcPosted: number;
  vcHeld: number;
  vcAvailable: number;
}
