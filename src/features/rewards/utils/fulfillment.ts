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
export function fulfillmentHref(reservation: string) {
  return `/rewards/fulfillment?${new URLSearchParams({ reservation })}`;
}
