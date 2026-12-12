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
  quote: z.uuid().optional(),
});

const root = "/rewards/procurement";

export function procurementRouteQuery(path: string) {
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
  if (budgetId && query.quote) params.set("quote", query.quote);
  const path = budgetId ? `${root}/${budgetId}` : root;
  return params.size ? `${path}?${params}` : path;
}
