const AUDIT_SEARCH_COLUMNS = [
  "action",
  "entity_table",
  "reason",
  "entity_key",
] as const;

/** Keep search values out of PostgREST's logical-filter grammar. */
export function buildAuditSearchFilter(search: string): string {
  const value = search.trim().replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const pattern = `"%${value}%"`;
  return AUDIT_SEARCH_COLUMNS.map(
    (column) => `${column}.ilike.${pattern}`,
  ).join(",");
}
