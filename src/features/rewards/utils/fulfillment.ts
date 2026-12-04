import {
  memberLifecycleQuerySchema,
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
