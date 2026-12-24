import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";

export function procurementScope(auth: UserAuthorizationResult) {
  if (auth.error || !auth.isAuthorized || !auth.isStaff) return null;

  const financeGrants = auth.activeRoles.filter(
    (grant) =>
      grant.role === "finance_lead" ||
      grant.role === "governance" ||
      grant.role === "platform_admin",
  );
  if (
    financeGrants.some(
      (grant) => grant.scope_type === "global" && grant.scope_id === null,
    )
  )
    return { kind: "global" } as const;

  const cohortIds = [
    ...new Set(
      financeGrants.flatMap((grant) =>
        grant.scope_type === "cohort" && grant.scope_id !== null
          ? [grant.scope_id]
          : [],
      ),
    ),
  ];
  return cohortIds.length ? ({ kind: "cohort", cohortIds } as const) : null;
}
