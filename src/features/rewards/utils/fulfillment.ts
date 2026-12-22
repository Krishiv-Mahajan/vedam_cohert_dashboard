import {
  reconciliationQuery,
  reconciliationRecordQuery,
} from "../types/reconciliation";
import {
  inventoryQuerySchema,
  inventoryDraftQuerySchema,
  inventoryRecordQuerySchema,
} from "../types/inventory";
import { procurementRouteQuery } from "../procurement/navigation";
import {
  memberLifecycleQuerySchema,
  fulfillmentQuerySchema,
  type FulfillmentResult,
} from "../types/fulfillment";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
/** Matches the existing RPC's global custodian requirement; staff/admin alone is insufficient. */
export function canOperateFulfillment(auth: UserAuthorizationResult): boolean {
  return (
    auth.isAuthorized &&
    auth.isStaff &&
    auth.activeRoles.some(
      (role) =>
        role.role === "rewards_custodian" && role.scope_type === "global",
    )
  );
}
export function lifecycleDiagnostic(operation: string, error?: unknown) {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(error.code)
      ? error.code
      : "unknown";
  console.error("[REWARD_LIFECYCLE_FAILED]", { operation, code });
}
export function managementHref(reservation: string) {
  return `/rewards/reservations/manage?${new URLSearchParams({ reservation })}`;
}
export function fulfillmentHref(
  reservation: string,
  query?: Pick<
    Extract<FulfillmentResult, { ok: true }>["data"]["query"],
    "state" | "before"
  >,
) {
  return `/rewards/fulfillment?${new URLSearchParams({ reservation, ...(query ? { state: query.state } : {}), ...(query?.before ? { before: query.before } : {}) })}`;
}
export function managementLoginHref(input: unknown) {
  const parsed = memberLifecycleQuerySchema.safeParse(input);
  const returnTo = parsed.success
    ? `/rewards/reservations/manage?${new URLSearchParams(parsed.data)}`
    : "/rewards/reservations";
  return `/login?${new URLSearchParams({ returnTo })}`;
}

/** Identity proxy integration: retain only validated reward navigation context. */
export function rewardLoginReturnTo(pathname: string, search: URLSearchParams) {
  const schema =
    procurementRouteQuery(pathname) ??
    (pathname === "/rewards/fulfillment"
      ? fulfillmentQuerySchema
      : pathname === "/rewards/reservations/manage"
        ? memberLifecycleQuerySchema
        : pathname === "/rewards/inventory"
          ? inventoryQuerySchema
          : pathname === "/rewards/inventory/draft"
            ? inventoryDraftQuerySchema
            : pathname === "/rewards/inventory/record"
              ? inventoryRecordQuerySchema
              : pathname === "/rewards/inventory/reconcile"
                ? reconciliationQuery
                : pathname === "/rewards/inventory/reconcile/record"
                  ? reconciliationRecordQuery
                  : null);
  if (!schema) return pathname;
  const keys = [...search.keys()];
  if (new Set(keys).size !== keys.length) return pathname;
  const parsed = schema.safeParse(Object.fromEntries(search));
  if (!parsed.success) return pathname;
  const query = new URLSearchParams(parsed.data).toString();
  return query ? `${pathname}?${query}` : pathname;
}
