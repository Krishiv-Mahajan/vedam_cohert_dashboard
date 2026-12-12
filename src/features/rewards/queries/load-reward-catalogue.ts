import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessRewards } from "@/features/administration/utils/admin-authorization";
import {
  catalogueCursor,
  catalogueQuerySchema,
  CATALOGUE_PAGE_SIZE,
  CATALOGUE_VARIANT_PAGE_SIZE,
  type CatalogueItem,
  type CatalogueResult,
  type CatalogueTerms,
} from "../types/catalogue";
import { cataloguePage, escapeCatalogueSearch } from "../utils/catalogue";

const itemFields =
  "id, name, description, kind, status, created_at, offer_terms_id, provider_confirmed_by, provider_confirmed_at" as const;
const variantFields =
  "id, item_id, sku, label, vc_price, status, available_qty, created_at" as const;
type ItemRow = Pick<
  Database["public"]["Tables"]["reward_items"]["Row"],
  | "id"
  | "name"
  | "description"
  | "kind"
  | "status"
  | "created_at"
  | "offer_terms_id"
  | "provider_confirmed_by"
  | "provider_confirmed_at"
>;
function memberItem(row: ItemRow): CatalogueItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    kind: row.kind,
    status: row.status,
    created_at: row.created_at,
    offer_terms_id: row.offer_terms_id,
    providerConfirmed: Boolean(
      row.provider_confirmed_by && row.provider_confirmed_at,
    ),
  };
}
function diagnostic(operation: string, error?: unknown) {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code)
      ? error.code
      : "unknown";
  // Trace only our fixed source file/line locations; never copy exception text,
  // arbitrary stack paths, query parameters, member IDs or DB messages.
  const trace =
    operation === "unexpected"
      ? [
          ...(new Error().stack ?? "").matchAll(
            /load-reward-catalogue\.(?:ts|js):[0-9]+:[0-9]+/g,
          ),
        ]
          .map(([frame]) => frame)
          .slice(0, 4)
      : undefined;
  console.error("[REWARDS_CATALOGUE_READ_FAILED]", {
    operation,
    code,
    category: error instanceof Error ? "exception" : "read_or_validation",
    ...(trace ? { trace } : {}),
  });
}
const failure = (operation: string, error?: unknown): CatalogueResult => {
  diagnostic(operation, error);
  return {
    ok: false,
    code: "unavailable",
    message: "Rewards could not be loaded. Please try again.",
  };
};

/** Read-only member catalogue. Published filters apply even when staff RLS sees drafts.
 * All IDs are validated; member balance comes exclusively from the verified session. */
export async function loadRewardCatalogue(
  supabase: SupabaseClient<Database>,
  input: unknown,
): Promise<CatalogueResult> {
  const parsed = catalogueQuerySchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      code: "invalid_query",
      message:
        "This catalogue link is invalid. Open the catalogue again to continue.",
    };
  const query = parsed.data;
  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user)
      return {
        ok: false,
        code: "unauthenticated",
        message: "Sign in to view rewards.",
      };
    const auth = await getUserAuthorization(supabase, user.id);
    if (auth.error) return failure("authorization");
    if (!canAccessRewards(auth))
      return {
        ok: false,
        code: "forbidden",
        message: "Rewards access is required.",
      };
    let list = supabase
      .from("reward_items")
      .select(itemFields)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(CATALOGUE_PAGE_SIZE + 1);
    if (query.kind !== "all") list = list.eq("kind", query.kind);
    if (query.q)
      list = list.ilike("name", `%${escapeCatalogueSearch(query.q)}%`);
    if (query.before) {
      const before = catalogueCursor(query.before);
      if (!before.success) return failure("cursor");
      list = list.or(
        `created_at.lt.${before.data.at},and(created_at.eq.${before.data.at},id.lt.${before.data.id})`,
      );
    }
    const [itemsRes, balanceRes] = await Promise.all([
      list,
      supabase
        .from("wallet_balances")
        .select("vc_available")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    if (itemsRes.error) return failure("items", itemsRes.error);
    let availableVc: number | null = null;
    if (balanceRes.error) diagnostic("balance", balanceRes.error);
    else if (!balanceRes.data) availableVc = 0;
    else if (
      typeof balanceRes.data.vc_available === "number" &&
      Number.isSafeInteger(balanceRes.data.vc_available)
    )
      availableVc = balanceRes.data.vc_available;
    else diagnostic("balance_validation");
    const page = cataloguePage(itemsRes.data ?? [], CATALOGUE_PAGE_SIZE);
    const data = {
      query,
      items: page.items.map(memberItem),
      nextCursor: page.nextCursor,
      availableVc,
      detail: null,
      itemUnavailable: false,
    };
    if (!query.item) return { ok: true, data };
    const itemRes = await supabase
      .from("reward_items")
      .select(itemFields)
      .eq("id", query.item)
      .eq("status", "published")
      .maybeSingle();
    if (itemRes.error) return failure("item_detail", itemRes.error);
    if (!itemRes.data)
      return { ok: true, data: { ...data, itemUnavailable: true } };
    const item = memberItem(itemRes.data);
    let variants = supabase
      .from("reward_variants")
      .select(variantFields)
      .eq("reconciliation_blocked", false)
      .eq("item_id", item.id)
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(CATALOGUE_VARIANT_PAGE_SIZE + 1);
    if (query.variantsBefore) {
      const before = catalogueCursor(query.variantsBefore);
      if (!before.success) return failure("variant_cursor");
      variants = variants.or(
        `created_at.lt.${before.data.at},and(created_at.eq.${before.data.at},id.lt.${before.data.id})`,
      );
    }
    const [variantsRes, termsRes, selectedRes] = await Promise.all([
      variants,
      item.offer_terms_id
        ? supabase
            .from("reward_offer_terms")
            .select(
              "id, version_number, status, hold_duration, collection_window, cancellation_terms, exchange_rules",
            )
            .eq("id", item.offer_terms_id)
            .eq("status", "approved")
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      query.variant
        ? supabase
            .from("reward_variants")
            .select(variantFields)
            .eq("reconciliation_blocked", false)
            .eq("id", query.variant)
            .eq("item_id", item.id)
            .eq("status", "published")
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (variantsRes.error) return failure("variants", variantsRes.error);
    if (termsRes.error) return failure("terms", termsRes.error);
    if (selectedRes.error)
      return failure("selected_variant", selectedRes.error);
    const t = termsRes.data;
    let terms: CatalogueTerms | null = null;
    if (
      t &&
      t.status === "approved" &&
      typeof t.hold_duration === "string" &&
      t.hold_duration.trim() &&
      t.collection_window.trim() &&
      t.cancellation_terms.trim() &&
      t.exchange_rules.trim()
    )
      terms = { ...t, hold_duration: t.hold_duration };
    const variantPage = cataloguePage(
      variantsRes.data ?? [],
      CATALOGUE_VARIANT_PAGE_SIZE,
    );
    return {
      ok: true,
      data: {
        ...data,
        detail: {
          item,
          variants: variantPage.items,
          nextCursor: variantPage.nextCursor,
          selectedVariant: selectedRes.data,
          variantUnavailable: Boolean(query.variant && !selectedRes.data),
          terms,
        },
      },
    };
  } catch (error) {
    return failure("unexpected", error);
  }
}
