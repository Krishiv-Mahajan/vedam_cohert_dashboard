import { createClient } from "@/lib/supabase/server";
import type { FutureBenefitItem } from "../types/benefits";

interface AdminVariantRow {
  id: string;
  item_id: string;
  sku: string;
  label: string;
  vc_price: number | null;
  status: "draft" | "confirmed" | "published" | "retired";
  received_qty: number;
  reserved_qty: number;
  fulfilled_qty: number;
  quarantined_qty: number;
  available_qty: number;
  created_at: string;
}

interface AdminTermsRow {
  id: string;
  version_number: number;
  status: "draft" | "approved" | "superseded";
  hold_duration: unknown;
  collection_window: string | null;
  cancellation_terms: string;
  exchange_rules: string | null;
  approved_at: string | null;
}

interface AdminBenefitItemRow {
  id: string;
  name: string;
  description: string | null;
  kind: "merch" | "benefit" | "experience";
  status: "draft" | "proposed" | "confirmed" | "published" | "retired";
  offer_terms_id: string | null;
  provider_confirmed_by: string | null;
  provider_confirmed_at: string | null;
  created_by: string | null;
  created_at: string;
  reward_variants: AdminVariantRow[] | null;
  reward_offer_terms: AdminTermsRow | AdminTermsRow[] | null;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  display_name: string | null;
}

/**
 * Retrieves all future benefits across all lifecycle states for staff management (W09).
 * Requires rewards_custodian, finance_lead, or governance role.
 */
export async function getFutureBenefitsAdmin(): Promise<{
  data: FutureBenefitItem[];
  error?: string;
}> {
  try {
    const supabase = await createClient();

    const { data: items, error: itemsError } = await supabase
      .from("reward_items")
      .select(
        `
        id,
        name,
        description,
        kind,
        status,
        offer_terms_id,
        provider_confirmed_by,
        provider_confirmed_at,
        created_by,
        created_at,
        reward_variants (
          id,
          item_id,
          sku,
          label,
          vc_price,
          status,
          received_qty,
          reserved_qty,
          fulfilled_qty,
          quarantined_qty,
          available_qty,
          created_at
        ),
        reward_offer_terms:reward_offer_terms!reward_items_offer_terms_id_fkey (
          id,
          version_number,
          status,
          hold_duration,
          collection_window,
          cancellation_terms,
          exchange_rules,
          approved_at
        )
      `,
      )
      .eq("kind", "benefit")
      .order("created_at", { ascending: false });

    if (itemsError) {
      return { data: [], error: itemsError.message };
    }

    const itemRows = (items ?? []) as unknown as AdminBenefitItemRow[];

    // Resolve profile names for provider_confirmed_by and created_by
    const profileIds = new Set<string>();
    itemRows.forEach((item) => {
      if (item.provider_confirmed_by)
        profileIds.add(item.provider_confirmed_by);
      if (item.created_by) profileIds.add(item.created_by);
    });

    const profileMap = new Map<string, string>();
    if (profileIds.size > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, display_name")
        .in("id", Array.from(profileIds));

      const profileRows = (profiles ?? []) as unknown as ProfileRow[];
      profileRows.forEach((p) => {
        profileMap.set(p.id, p.display_name || p.full_name || "Staff Member");
      });
    }

    const formattedItems: FutureBenefitItem[] = itemRows.map((item) => {
      const terms = Array.isArray(item.reward_offer_terms)
        ? item.reward_offer_terms[0]
        : item.reward_offer_terms;

      const variants = (item.reward_variants ?? []).map((v) => ({
        id: v.id,
        itemId: v.item_id,
        sku: v.sku,
        label: v.label,
        vcPrice: v.vc_price,
        status: v.status,
        receivedQty: v.received_qty,
        reservedQty: v.reserved_qty,
        fulfilledQty: v.fulfilled_qty,
        quarantinedQty: v.quarantined_qty,
        availableQty: v.available_qty,
        createdAt: v.created_at,
      }));

      return {
        id: item.id,
        name: item.name,
        description: item.description,
        kind: "benefit",
        status: item.status,
        offerTermsId: item.offer_terms_id,
        terms: terms
          ? {
              id: terms.id,
              versionNumber: terms.version_number,
              status: terms.status,
              holdDuration: String(terms.hold_duration),
              collectionWindow: terms.collection_window,
              cancellationTerms: terms.cancellation_terms,
              exchangeRules: terms.exchange_rules,
              draftedByName: null,
              approvedByName: null,
              approvedAt: terms.approved_at,
            }
          : null,
        providerConfirmedBy: item.provider_confirmed_by,
        providerConfirmedByName: item.provider_confirmed_by
          ? profileMap.get(item.provider_confirmed_by) || null
          : null,
        providerConfirmedAt: item.provider_confirmed_at,
        createdBy: item.created_by,
        createdByName: item.created_by
          ? profileMap.get(item.created_by) || null
          : null,
        createdAt: item.created_at,
        variants,
      };
    });

    return { data: formattedItems };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load benefits";
    return { data: [], error: message };
  }
}
