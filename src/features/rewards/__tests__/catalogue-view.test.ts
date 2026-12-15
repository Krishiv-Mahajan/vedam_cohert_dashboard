import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CatalogueView,
  CatalogueDetailView,
} from "../components/catalogue-view";
import type { CatalogueData, CatalogueDetail } from "../types/catalogue";
import {
  sampleCatalogueItem as item,
  sampleCatalogueDetail as detail,
  sampleCatalogueVariant as variant,
} from "./catalogue-fixtures";
const empty: CatalogueData = {
  query: { kind: "all", q: "" },
  items: [],
  nextCursor: null,
  availableVc: 0,
  detail: null,
  itemUnavailable: false,
};
const renderList = (data: CatalogueData) =>
  renderToStaticMarkup(React.createElement(CatalogueView, { data }));
const renderDetail = (
  data: CatalogueDetail,
  availableVc: number | null = 100,
) =>
  renderToStaticMarkup(
    React.createElement(CatalogueDetailView, {
      detail: data,
      availableVc,
      query: { kind: "all", q: "", item: item.id },
    }),
  );
describe("F18 rendered catalogue and detail states", () => {
  it("renders empty, filtered-empty and missing-item states truthfully", () => {
    assert.match(renderList(empty), /No confirmed rewards published yet/);
    assert.match(
      renderList({ ...empty, query: { kind: "merchandise", q: "shirt" } }),
      /No matching rewards/,
    );
    assert.match(
      renderList({ ...empty, itemUnavailable: true }),
      /Only published items can be opened/,
    );
  });
  it("exposes schema-backed categories, named filters and item detail links", () => {
    const html = renderList({ ...empty, items: [item] });
    for (const text of [
      "Search reward names",
      "Category",
      "Merchandise",
      "Benefits &amp; passes",
      "Cohort T-shirt",
    ])
      assert.ok(html.includes(text));
    assert.match(
      html,
      /aria-label="View options and terms for Cohort T-shirt"/,
    );
    assert.doesNotMatch(html, /value="experience"/);
  });
  it("keeps unknown balance different from a genuine zero", () => {
    assert.match(
      renderList({ ...empty, availableVc: null }),
      /Balance unavailable/,
    );
    assert.match(renderList(empty), /0 VC/);
  });
  it("shows exact selected size, SKU, received availability, price and approved terms", () => {
    const html = renderDetail(detail);
    for (const text of [
      "Small",
      "SHIRT-S",
      "30 VC",
      "2 available",
      "Approved version",
      "1 day",
      "Hold released on cancellation",
      "Substitution requires member agreement",
    ])
      assert.ok(html.includes(text));
    assert.match(html, /Stock and balance checks passed/);
    assert.doesNotMatch(html, /Confirm &amp; Place Hold/);
  });
  it("shows an unavailable requested variant without silently marking another size selected", () => {
    const html = renderDetail({
      ...detail,
      selectedVariant: null,
      variantUnavailable: true,
    });
    assert.match(html, /Selected option unavailable/);
    assert.doesNotMatch(html, /aria-current="true"/);
  });
  it("does not imply standard terms or a free price when data is missing", () => {
    const html = renderDetail({
      ...detail,
      terms: null,
      selectedVariant: { ...variant, vc_price: null },
    });
    assert.match(html, /Approved terms are unavailable/);
    assert.match(html, /No standard terms/);
    assert.match(html, /Price unavailable/);
    assert.doesNotMatch(html, /Standard terms apply/);
  });
  it("escapes provider/catalogue text and displays sold-out variant information", () => {
    const html = renderDetail({
      ...detail,
      item: { ...item, description: "<script>secret()</script>" },
      selectedVariant: { ...variant, available_qty: 0 },
    });
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /Sold out/);
  });
});
