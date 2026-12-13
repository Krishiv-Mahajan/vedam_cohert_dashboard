import { z } from "zod";
import { catalogueCursor } from "../types/catalogue";

const cursor = z
  .string()
  .max(128)
  .refine((value) => catalogueCursor(value).success)
  .optional();
export const procurementPageQuery = z.strictObject({ before: cursor });
export const procurementBudgetQuery = procurementPageQuery.extend({
  budgetsBefore: cursor,
  commitmentsBefore: cursor,
  actualBefore: cursor,
  quote: z.uuid().optional(),
});

export const reconciliationMonth = z
  .string()
  .regex(/^(20[0-9]{2}|21[0-9]{2})-(0[1-9]|1[0-2])$/);
export const reconciliationPageQuery = z.strictObject({
  month: reconciliationMonth.optional(),
});
export const procurementReconciliationPath =
  "/rewards/procurement/reconciliation";

const root = "/rewards/procurement";

export function procurementRouteQuery(path: string) {
  if (path === procurementReconciliationPath) return reconciliationPageQuery;
  if (path === root) return procurementPageQuery;
  if (
    path.startsWith(`${root}/`) &&
    z.uuid().safeParse(path.slice(root.length + 1)).success
  )
    return procurementBudgetQuery;
  return null;
}

export function procurementHref(
  budgetId?: string,
  query: z.infer<typeof procurementBudgetQuery> = {},
) {
  const params = new URLSearchParams();
  if (query.before) params.set("before", query.before);
  if (budgetId && query.budgetsBefore)
    params.set("budgetsBefore", query.budgetsBefore);
  if (budgetId && query.commitmentsBefore)
    params.set("commitmentsBefore", query.commitmentsBefore);
  if (budgetId && query.actualBefore)
    params.set("actualBefore", query.actualBefore);
  if (budgetId && query.quote) params.set("quote", query.quote);
  const path = budgetId ? `${root}/${budgetId}` : root;
  return params.size ? `${path}?${params}` : path;
}
