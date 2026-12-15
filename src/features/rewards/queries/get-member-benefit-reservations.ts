import { createClient } from "@/lib/supabase/server";
import type { BenefitReservationItem } from "../types/benefits";

interface ReservationRow {
  id: string;
  request_id: string;
  user_id: string;
  wallet_id: string;
  variant_id: string;
  fulfilled_variant_id: string | null;
  fulfilled_by: string | null;
  vc_price: number;
  status:
    | "reserved"
    | "ready_for_collection"
    | "fulfilled"
    | "cancelled"
    | "expired"
    | "failed"
    | "refunded";
  expires_at: string;
  ready_at: string | null;
  fulfilled_at: string | null;
  closed_at: string | null;
  close_reason: string | null;
  refund_transaction_id: string | null;
  created_at: string;
  reward_variants: {
    id: string;
    label: string;
    sku: string;
    reward_items: {
      name: string;
      kind: string;
    } | null;
  } | null;
  issued_variant: { label: string; sku: string } | null;
  profiles: {
    id: string;
    full_name: string | null;
    display_name: string | null;
  } | null;
}

/**
 * Retrieves reservations for a member or for staff inspection.
 * If userId is provided, queries for that user. Otherwise queries all reservations (staff role required).
 */
export async function getMemberBenefitReservations(userId?: string): Promise<{
  data: BenefitReservationItem[];
  error?: string;
}> {
  try {
    const supabase = await createClient();

    let query = supabase
      .from("reward_reservations")
      .select(
        `
        id,
        request_id,
        user_id,
        wallet_id,
        variant_id,
        fulfilled_variant_id,
        fulfilled_by,
        vc_price,
        status,
        expires_at,
        ready_at,
        fulfilled_at,
        closed_at,
        close_reason,
        refund_transaction_id,
        created_at,
        reward_variants:reward_variants!reward_reservations_variant_id_fkey (
          id,
          label,
          sku,
          reward_items (
            name,
            kind
          )
        ),
        issued_variant:reward_variants!reward_reservations_fulfilled_variant_id_fkey (label, sku),
        profiles!reward_reservations_user_id_fkey (
          id,
          full_name,
          display_name
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const { data: reservations, error: resError } = await query;

    if (resError) {
      return { data: [], error: resError.message };
    }

    const resRows = (reservations ?? []) as unknown as ReservationRow[];

    // Filter to benefit reservations
    const formatted: BenefitReservationItem[] = resRows
      .filter((r) => r.reward_variants?.reward_items?.kind === "benefit")
      .map((r) => ({
        id: r.id,
        requestId: r.request_id,
        userId: r.user_id,
        userName:
          r.profiles?.display_name || r.profiles?.full_name || "Cohort Member",
        userEmail: null,
        walletId: r.wallet_id,
        variantId: r.variant_id,
        variantLabel: r.reward_variants?.label || "Pass",
        variantSku: r.reward_variants?.sku ?? null,
        issuedVariant: r.fulfilled_variant_id
          ? {
              id: r.fulfilled_variant_id,
              label: r.issued_variant?.label ?? null,
              sku: r.issued_variant?.sku ?? null,
            }
          : null,
        fulfilledBy: userId ? null : r.fulfilled_by,
        itemName: r.reward_variants?.reward_items?.name || "Benefit",
        vcPrice: r.vc_price,
        status: r.status,
        expiresAt: r.expires_at,
        readyAt: r.ready_at,
        fulfilledAt: r.fulfilled_at,
        closedAt: r.closed_at,
        closeReason: r.close_reason,
        refundTransactionId: r.refund_transaction_id,
        createdAt: r.created_at,
      }));

    return { data: formatted };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load reservations";
    return { data: [], error: message };
  }
}
