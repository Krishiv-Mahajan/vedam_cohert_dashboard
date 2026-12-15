import { createClient } from "@/lib/supabase/server";
import type { BenefitOfferTerms } from "../types/benefits";

interface OfferTermRow {
  id: string;
  version_number: number;
  benefit_item_id: string | null;
  status: "draft" | "approved" | "superseded";
  hold_duration: unknown;
  collection_window: string | null;
  cancellation_terms: string;
  exchange_rules: string | null;
  drafted_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
}

interface ProfileRow {
  id: string;
  full_name: string | null;
  display_name: string | null;
}

/**
 * Retrieves offer terms and checks Decision D05 resolution status.
 */
export async function getBenefitTerms(): Promise<{
  approvedTerms: BenefitOfferTerms[];
  allTerms: BenefitOfferTerms[];
  isD05Resolved: boolean;
  error?: string;
}> {
  try {
    const supabase = await createClient();

    // 1. Fetch terms
    const { data: terms, error: termsError } = await supabase
      .from("reward_offer_terms")
      .select(
        `
        id,
        version_number,
        benefit_item_id,
        status,
        hold_duration,
        collection_window,
        cancellation_terms,
        exchange_rules,
        drafted_by,
        approved_by,
        approved_at
      `,
      )
      .order("version_number", { ascending: false });

    if (termsError) {
      return {
        approvedTerms: [],
        allTerms: [],
        isD05Resolved: false,
        error: termsError.message,
      };
    }

    // 2. Check Decision D05
    const { data: d05Decision } = await supabase
      .from("policy_decisions")
      .select("code, status")
      .eq("code", "D05")
      .maybeSingle();

    const isD05Resolved = d05Decision?.status === "resolved";

    const termRows = (terms ?? []) as unknown as OfferTermRow[];

    // 3. Resolve profile names
    const profileIds = new Set<string>();
    termRows.forEach((t) => {
      if (t.drafted_by) profileIds.add(t.drafted_by);
      if (t.approved_by) profileIds.add(t.approved_by);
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

    const formatted: BenefitOfferTerms[] = termRows.map((t) => ({
      id: t.id,
      benefitItemId: t.benefit_item_id,
      draftedById: t.drafted_by,
      versionNumber: t.version_number,
      status: t.status,
      holdDuration: String(t.hold_duration),
      collectionWindow: t.collection_window,
      cancellationTerms: t.cancellation_terms,
      exchangeRules: t.exchange_rules,
      draftedByName: t.drafted_by ? profileMap.get(t.drafted_by) || null : null,
      approvedByName: t.approved_by
        ? profileMap.get(t.approved_by) || null
        : null,
      approvedAt: t.approved_at,
    }));

    const approved = formatted.filter((t) => t.status === "approved");

    return {
      approvedTerms: approved,
      allTerms: formatted,
      isD05Resolved,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load offer terms";
    return {
      approvedTerms: [],
      allTerms: [],
      isD05Resolved: false,
      error: message,
    };
  }
}
