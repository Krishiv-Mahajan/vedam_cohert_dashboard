import {
  reconciliationRecordQuery,
  reconciliationQuery,
} from "../types/reconciliation";
import {
  inventoryQuerySchema,
  inventoryDraftQuerySchema,
  inventoryRecordQuerySchema,
  movementId,
  type InventoryQuery,
} from "../types/inventory";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
export function inventoryAccess(auth: UserAuthorizationResult) {
  const global = auth.error
    ? []
    : auth.activeRoles.filter(
        (r) => r.scope_type === "global" && r.scope_id === null,
      );
  const receive = global.some((r) => r.role === "rewards_custodian");
  return {
    manage: receive || global.some((r) => r.role === "finance_lead"),
    receive,
  };
}

export function movementCursor(input: unknown): string | undefined {
  const parsed = movementId.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}
/** Keep the list page; cursors for another SKU must never filter this SKU's history. */
export function inventoryHref(
  query: InventoryQuery = {},
  changes: Partial<InventoryQuery> = {},
) {
  const next = { ...query, ...changes };
  if ("variant" in changes && changes.variant !== query.variant) {
    next.before = changes.before;
    next.receipts = changes.receipts;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next))
    if (value !== undefined) params.set(key, value);
  const search = params.toString();
  return `/rewards/inventory${search ? `?${search}` : ""}`;
}
export function inventorySavedHref(returnTo: string, variantId?: string) {
  const url = new URL(returnTo, "https://inventory.local");
  if (
    url.origin === "https://inventory.local" &&
    url.pathname === "/rewards/inventory/reconcile"
  ) {
    const checked = reconciliationQuery.safeParse(
      Object.fromEntries(url.searchParams),
    );
    if (!checked.success) return "/rewards/inventory";
    const next = { ...checked.data };
    if (variantId && variantId !== next.variant) {
      const id = reconciliationQuery.safeParse({ variant: variantId });
      if (!id.success) return "/rewards/inventory";
      next.variant = variantId;
      delete next.countsBefore;
      delete next.adjustmentsBefore;
    }
    return `/rewards/inventory/reconcile?${new URLSearchParams(Object.entries(next).filter((entry): entry is [string, string] => typeof entry[1] === "string"))}`;
  }
  const parsed =
    url.origin === "https://inventory.local" &&
    ["/rewards/inventory", "/rewards/inventory/reconcile"].includes(
      url.pathname,
    )
      ? inventoryQuerySchema.safeParse(Object.fromEntries(url.searchParams))
      : null;
  const query = parsed?.success ? parsed.data : {};
  const variant = inventoryQuerySchema.safeParse({ variant: variantId });
  const saved = inventoryHref(
    query,
    variant.success && variant.data.variant
      ? { variant: variant.data.variant }
      : {},
  );
  return url.pathname === "/rewards/inventory/reconcile" &&
    url.origin === "https://inventory.local"
    ? saved.replace("/rewards/inventory", "/rewards/inventory/reconcile")
    : saved;
}
export type InventoryPage =
  "workspace" | "draft" | "record" | "reconcile" | "reconcile_record";
export function inventoryLoginHref(page: InventoryPage, input: unknown) {
  const parsed =
    page === "workspace"
      ? inventoryQuerySchema.safeParse(input)
      : page === "reconcile"
        ? reconciliationQuery.safeParse(input)
        : page === "draft"
          ? inventoryDraftQuerySchema.safeParse(input)
          : page === "reconcile_record"
            ? reconciliationRecordQuery.safeParse(input)
            : inventoryRecordQuerySchema.safeParse(input);
  const suffix =
    page === "workspace"
      ? ""
      : page === "reconcile_record"
        ? "/reconcile/record"
        : `/${page}`;
  const params = parsed.success
    ? new URLSearchParams(
        Object.entries(parsed.data).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      ).toString()
    : "";
  const returnTo = parsed.success
    ? `/rewards/inventory${suffix}${params ? `?${params}` : ""}`
    : "/rewards/inventory";
  return `/login?${new URLSearchParams({ returnTo })}`;
}
