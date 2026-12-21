function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function stockExceptionSummary(
  payload: Record<string, unknown>,
  linkedSku?: string,
) {
  const variantId = text(payload.variant_id);
  const sku =
    linkedSku ??
    (variantId ? null : (text(payload.variant_sku) ?? text(payload.sku)));
  const type = text(payload.adjustment_type) ?? text(payload.type);
  const quantity = payload.quantity;
  return {
    variantLabel: sku || !variantId ? "Item Variant SKU" : "Item Variant ID",
    variant: sku ?? variantId ?? "Not recorded",
    adjustmentType: type?.replaceAll("_", " ") ?? "Not recorded",
    quantity:
      typeof quantity === "number" || text(quantity)
        ? `${quantity} units`
        : "Not recorded",
  };
}
