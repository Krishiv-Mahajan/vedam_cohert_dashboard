import type {
  CatalogueDetail,
  CatalogueItem,
  CatalogueVariant,
  CatalogueTerms,
} from "../types/catalogue";
export const catalogueIds = {
  user: "10000000-0000-4000-8000-000000000001",
  item: "20000000-0000-4000-8000-000000000001",
  otherItem: "20000000-0000-4000-8000-000000000002",
  variant: "30000000-0000-4000-8000-000000000001",
  soldOut: "30000000-0000-4000-8000-000000000002",
  foreignVariant: "30000000-0000-4000-8000-000000000003",
  terms: "40000000-0000-4000-8000-000000000001",
};
export const catalogueTime = "2026-12-01T04:00:00.123456+00:00";
export const sampleCatalogueItem: CatalogueItem = {
  id: catalogueIds.item,
  name: "Cohort T-shirt",
  description: "Confirmed cotton apparel",
  kind: "merchandise",
  status: "published",
  created_at: catalogueTime,
  offer_terms_id: catalogueIds.terms,
  providerConfirmed: false,
};
export const sampleCatalogueVariant: CatalogueVariant = {
  id: catalogueIds.variant,
  item_id: catalogueIds.item,
  sku: "SHIRT-S",
  label: "Small",
  vc_price: 30,
  available_qty: 2,
  status: "published",
  created_at: catalogueTime,
};
export const sampleCatalogueTerms: CatalogueTerms = {
  id: catalogueIds.terms,
  version_number: 1,
  status: "approved",
  hold_duration: "1 day",
  collection_window: "Collect at the next event",
  cancellation_terms: "Hold released on cancellation",
  exchange_rules: "Substitution requires member agreement",
};
export const sampleCatalogueDetail: CatalogueDetail = {
  item: sampleCatalogueItem,
  variants: [sampleCatalogueVariant],
  selectedVariant: sampleCatalogueVariant,
  terms: sampleCatalogueTerms,
  nextCursor: null,
  variantUnavailable: false,
};
