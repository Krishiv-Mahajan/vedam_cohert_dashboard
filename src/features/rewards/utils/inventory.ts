import {
  reconciliationRecordQuery,
  reconciliationQuery,
  type ReconciliationQuery,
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
    manage:
      receive ||
      global.some(
        (r) =>
          r.role === "finance_lead" ||
          r.role === "governance" ||
          r.role === "platform_admin",
      ),
    receive,
    approveTerms: global.some(
      (r) =>
        r.role === "finance_lead" ||
        r.role === "governance" ||
        r.role === "platform_admin",
    ),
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
/** Pass only workspace keys when returning from a draft or record form. */
export function inventoryWorkspaceQuery({
  variant,
  after,
  before,
  receipts,
}: InventoryQuery): InventoryQuery {
  return { variant, after, before, receipts };
}

export function inventoryDraftHref(
  query: InventoryQuery,
  item?: string,
  request?: string,
) {
  return inventoryFormPath("draft", {
    ...inventoryWorkspaceQuery(query),
    item,
    request,
  });
}

export function inventoryRecordHref(
  query: InventoryQuery,
  variant: string,
  kind: "plan" | "delivery",
  request?: string,
) {
  const context = inventoryWorkspaceQuery(query);
  if (context.variant !== variant) {
    delete context.before;
    delete context.receipts;
  }
  return inventoryFormPath("record", { ...context, variant, kind, request });
}

function inventoryFormPath(
  page: "draft" | "record" | "reconcile" | "reconcile/record",
  fields: Record<string, string | undefined>,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) params.set(key, value);
  }
  return `/rewards/inventory/${page}${params.size ? `?${params}` : ""}`;
}

export function reconciliationHref(query: ReconciliationQuery) {
  return inventoryFormPath("reconcile", {
    variant: query.variant,
    countsBefore: query.countsBefore,
    adjustmentsBefore: query.adjustmentsBefore,
  });
}

export function reconciliationRecordHref(
  query: ReconciliationQuery,
  kind: "count" | "adjustment",
  request?: string,
) {
  return inventoryFormPath("reconcile/record", {
    variant: query.variant,
    countsBefore: query.countsBefore,
    adjustmentsBefore: query.adjustmentsBefore,
    kind,
    request,
  });
}

export function inventorySavedHref(returnTo: string, variantId?: string) {
  let url: URL;
  try {
    url = new URL(returnTo, "https://inventory.local");
  } catch {
    return inventoryHref();
  }
  if (
    url.origin !== "https://inventory.local" ||
    new Set(url.searchParams.keys()).size !==
      [...url.searchParams.keys()].length
  )
    return inventoryHref();
  const params = Object.fromEntries(url.searchParams);
  if (url.pathname === "/rewards/inventory/reconcile") {
    const checked = reconciliationQuery.safeParse(params);
    if (!checked.success) return inventoryHref();
    if (variantId && variantId !== checked.data.variant) {
      const target = reconciliationQuery.safeParse({ variant: variantId });
      return target.success ? reconciliationHref(target.data) : inventoryHref();
    }
    return reconciliationHref(checked.data);
  }
  if (url.pathname !== "/rewards/inventory") return inventoryHref();
  const parsed = inventoryQuerySchema.safeParse(params);
  const variant = inventoryQuerySchema.safeParse({ variant: variantId });
  return inventoryHref(
    parsed.success ? parsed.data : {},
    variant.success && variant.data.variant
      ? { variant: variant.data.variant }
      : {},
  );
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
