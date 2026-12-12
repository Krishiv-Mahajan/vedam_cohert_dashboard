import {
  rewardLoginReturnTo,
  fulfillmentHref,
  managementLoginHref,
} from "../utils/fulfillment";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyLifecycleCommand } from "../queries/apply-lifecycle-command";
import {
  loadFulfillmentDesk,
  loadMemberLifecycle,
} from "../queries/load-fulfillment";
import { FulfillmentView } from "../components/fulfillment-view";
import {
  lifecycleClient,
  lifecycleIds as ids,
  lifecycleRecord as row,
} from "./fulfillment-fixtures";
const fulfill = {
  operation: "fulfill",
  reservationId: ids.reservation,
  verificationNote: "Checked in person",
  verifiedVariantId: ids.variant,
  memberAcknowledged: true,
};
const cancel = {
  operation: "cancel",
  reservationId: ids.reservation,
  reason: "Changed plans",
};
const substitute = {
  operation: "substitute",
  reservationId: ids.reservation,
  substituteVariantId: ids.otherVariant,
  expectedConsentVersion: 0,
  memberAgreed: true,
};
describe("PR4 action authorization and contracts", () => {
  it("rejects forged actors, overlong reasons, absent acknowledgment and unknown fields before queries", async () => {
    for (const input of [
      { ...fulfill, userId: ids.peer },
      { ...fulfill, memberAcknowledged: false },
      { ...fulfill, memberAcknowledged: null },
      { ...fulfill, verificationNote: " " },
      { ...fulfill, verifiedVariantId: undefined },
      { ...fulfill, verifiedVariantId: "bad" },
      { ...cancel, walletId: ids.peer },
      { ...cancel, reason: "x".repeat(1001) },
      { ...substitute, memberAgreed: false },
      ...[undefined, null, -1, 0.5, "0", 2147483648].map(
        (expectedConsentVersion) => ({ ...substitute, expectedConsentVersion }),
      ),
      { ...substitute, substituteVariantId: "invalid" },
    ]) {
      const { db, requests } = lifecycleClient();
      assert.equal((await applyLifecycleCommand(db, input)).ok, false);
      assert.equal(requests.length, 0);
    }
  });
  it("requires a real session before any operational queries", async () => {
    const { db, requests } = lifecycleClient({ anonymous: true });
    assert.equal((await applyLifecycleCommand(db, cancel)).ok, false);
    assert.equal(requests.length, 0);
  });
  for (const [role, scope] of [
    ["finance_lead", "global"],
    ["governance", "global"],
    ["platform_admin", "global"],
    ["rewards_custodian", "cohort"],
    ["rewards_custodian", "track"],
  ])
    it(`does not confuse ${scope} ${role} with global custodian authority`, async () => {
      const { db, requests } = lifecycleClient({ role, scope, own: false });
      assert.equal((await applyLifecycleCommand(db, fulfill)).ok, false);
      assert.equal((await loadFulfillmentDesk(db, {})).ok, false);
      assert.ok(
        !requests.some(
          (r) =>
            r.url.pathname.endsWith("reward_reservations") ||
            r.url.pathname.includes("/rpc/"),
        ),
      );
    });
  it("binds member cancellation to its own record and sends no actor/stock/balance fields", async () => {
    const { db, requests } = lifecycleClient();
    assert.deepEqual(await applyLifecycleCommand(db, cancel), { ok: true });
    assert.equal(
      requests
        .find((r) => r.url.pathname.endsWith("reward_reservations"))
        ?.url.searchParams.get("user_id"),
      `eq.${ids.actor}`,
    );
    assert.deepEqual(
      requests.find((r) => r.url.pathname.includes("/rpc/"))?.body,
      {
        p_reservation_id: ids.reservation,
        p_reason: "Changed plans",
        p_outcome: "cancelled",
      },
    );
  });
  it("denies a peer cancellation and staff-supplied substitution consent", async () => {
    for (const [config, input] of [
      [{ own: false }, cancel],
      [{ role: "rewards_custodian", own: false }, substitute],
    ] as const) {
      const { db, requests } = lifecycleClient(config);
      assert.equal((await applyLifecycleCommand(db, input)).ok, false);
      assert.ok(!requests.some((r) => r.url.pathname.includes("/rpc/")));
    }
  });
  it("blocks custodian self-fulfillment before the command", async () => {
    const { db, requests } = lifecycleClient({
      role: "rewards_custodian",
      own: true,
    });
    const result = await applyLifecycleCommand(db, fulfill);
    assert.equal(result.ok, false);
    assert.ok(!requests.some((r) => r.url.pathname.includes("/rpc/")));
  });
  it("passes explicit member consent and the exact substitute ID", async () => {
    const { db, requests } = lifecycleClient();
    assert.equal((await applyLifecycleCommand(db, substitute)).ok, true);
    assert.deepEqual(
      requests.find((r) => r.url.pathname.includes("/rpc/"))?.body,
      {
        p_reservation_id: ids.reservation,
        p_substitute_variant_id: ids.otherVariant,
        p_expected_consent_version: 0,
      },
    );
  });
  it("records a verified handover through the canonical RPC and returns its debit ID", async () => {
    const { db, requests } = lifecycleClient({
      role: "rewards_custodian",
      own: false,
    });
    assert.deepEqual(await applyLifecycleCommand(db, fulfill), {
      ok: true,
      debitId: ids.debit,
    });
    assert.deepEqual(
      requests.find((r) => r.url.pathname.includes("/rpc/"))?.body,
      {
        p_reservation_id: ids.reservation,
        p_verification_note: "Checked in person",
        p_verified_variant_id: ids.variant,
        p_member_acknowledged: true,
      },
    );
  });
  for (const [operation, outcome] of [
    ["expire", "expired"],
    ["fail", "failed"],
  ])
    it(`maps ${operation} to its specific terminal outcome`, async () => {
      const { db, requests } = lifecycleClient({
        role: "rewards_custodian",
        own: false,
      });
      assert.equal(
        (
          await applyLifecycleCommand(db, {
            operation,
            reservationId: ids.reservation,
            reason: "Recorded reason",
          })
        ).ok,
        true,
      );
      assert.equal(
        requests.find((r) => r.url.pathname.includes("/rpc/"))?.body?.p_outcome,
        outcome,
      );
    });
  for (const [code, expected] of [
    ["P4001", "changed"],
    ["P4002", "expired"],
    ["P4003", "hold_invalid"],
    ["P4004", "substitute_unavailable"],
    ["P4005", "changed"],
    ["P4006", "changed"],
    ["42501", "forbidden"],
    ["22023", "invalid"],
    ["XX000", "uncertain"],
  ])
    it(`classifies ${code} without raw database diagnostics`, async () => {
      const { db } = lifecycleClient({
        rpcError: { code, message: "private SQL and account identifiers" },
      });
      const result = await applyLifecycleCommand(db, cancel);
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, expected);
      assert.doesNotMatch(
        JSON.stringify(result),
        /private SQL|account identifiers/,
      );
    });
  it("does not claim settlement when no debit reference was returned", async () => {
    const { db } = lifecycleClient({
      role: "rewards_custodian",
      own: false,
      rpcData: null,
    });
    const result = await applyLifecycleCommand(db, fulfill);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "uncertain");
  });
  it("withholds commands when membership or record lookup fails", async () => {
    for (const fail of ["cohort_memberships", "reward_reservations"]) {
      const { db, requests } = lifecycleClient({ fail });
      assert.equal((await applyLifecycleCommand(db, cancel)).ok, false);
      assert.ok(!requests.some((r) => r.url.pathname.includes("/rpc/")));
    }
  });
});
describe("PR4 query privacy and scope", () => {
  it("rejects owner/filter injection and invalid detail IDs before any reads", async () => {
    for (const input of [
      { userId: ids.peer },
      { state: "open),user_id.neq.null" },
      { reservation: "bad" },
    ]) {
      const { db, requests } = lifecycleClient({ role: "rewards_custodian" });
      assert.equal((await loadFulfillmentDesk(db, input)).ok, false);
      assert.equal(requests.length, 0);
    }
  });
  it("filters member detail by session user and published substitutes of the same item", async () => {
    const { db, requests } = lifecycleClient();
    const result = await loadMemberLifecycle(db, {
      reservation: ids.reservation,
    });
    assert.equal(result.ok, true);
    const lookup = requests.find((r) =>
      r.url.pathname.endsWith("reward_reservations"),
    );
    assert.equal(lookup?.url.searchParams.get("user_id"), `eq.${ids.actor}`);
    assert.ok(
      !lookup?.url.searchParams.get("select")?.split(",").includes("user_id"),
    );
    const variants = requests.find((r) => r.url.searchParams.has("item_id"));
    assert.equal(variants?.url.searchParams.get("item_id"), `eq.${ids.item}`);
    assert.equal(variants?.url.searchParams.get("status"), "eq.published");
    assert.equal(variants?.url.searchParams.get("limit"), "26");
  });
  it("does not reveal a peer's details even to a broad-read custodian on the member route", async () => {
    const { db } = lifecycleClient({ role: "rewards_custodian", own: false });
    const result = await loadMemberLifecycle(db, {
      reservation: ids.reservation,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "not_found");
  });
  it("loads the agreed exact label/SKU within the original item for custodian verification", async () => {
    const { db, requests } = lifecycleClient({
      role: "rewards_custodian",
      own: false,
      rows: [
        {
          ...row,
          substitute_variant_id: ids.otherVariant,
          substitute_agreed_at: row.created_at,
        },
      ],
    });
    const result = await loadFulfillmentDesk(db, {
      reservation: ids.reservation,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.detail?.agreedOption?.label, "Medium");
      assert.equal(result.data.detail?.agreedOption?.sku, "SHIRT-M");
    }
    assert.ok(
      requests.some(
        ({ url }) =>
          url.pathname.endsWith("reward_variants") &&
          url.searchParams.get("id") === `in.(${ids.otherVariant})` &&
          url.searchParams.get("item_id") === `eq.${ids.item}`,
      ),
    );
  });
  it("keeps cancellation usable when original catalogue metadata is no longer readable", async () => {
    const { db } = lifecycleClient({ originalMissing: true });
    const result = await loadMemberLifecycle(db, {
      reservation: ids.reservation,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.original, null);
      assert.equal(result.data.options[0]?.id, ids.otherVariant);
      assert.equal(result.data.hold?.status, "active");
    }
  });
  it("filters overdue open holds without inventing release status", async () => {
    const { db, requests } = lifecycleClient({
      role: "rewards_custodian",
      own: false,
    });
    const result = await loadFulfillmentDesk(db, {
      state: "overdue",
      reservation: ids.reservation,
    });
    assert.equal(result.ok, true);
    const list = requests.find(
      (r) =>
        r.url.pathname.endsWith("reward_reservations") &&
        !r.url.searchParams.has("id"),
    );
    assert.equal(
      list?.url.searchParams.get("status"),
      "in.(reserved,ready_for_collection)",
    );
    assert.match(list?.url.searchParams.get("expires_at") ?? "", /^lte\./);
    if (result.ok) assert.equal(result.data.detail?.memberReference, ids.peer);
  });
  it("uses cursor pagination and a sentinel without exposing wallet or roster data", async () => {
    const rows = Array.from({ length: 26 }, (_, index) => ({
      ...row,
      id: `19100000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    }));
    const { db, requests } = lifecycleClient({
      role: "rewards_custodian",
      rows,
    });
    const result = await loadFulfillmentDesk(db, {});
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.rows.length, 25);
      assert.equal(
        result.data.nextCursor,
        `${rows[24].created_at}~${rows[24].id}`,
      );
    }
    assert.ok(
      !requests.some(
        (r) =>
          r.url.pathname.endsWith("wallet_balances") ||
          r.url.pathname.endsWith("profiles"),
      ),
    );
  });
  it("fails closed if the hold or option query fails", async () => {
    for (const fail of ["vc_holds", "reward_variants"]) {
      assert.equal(
        (
          await loadMemberLifecycle(lifecycleClient({ fail }).db, {
            reservation: ids.reservation,
          })
        ).ok,
        false,
      );
    }
  });
  it("logs only a fixed operation and diagnostic code", async () => {
    const entries: unknown[][] = [];
    const saved = console.error;
    console.error = (...args: unknown[]) => {
      entries.push(args);
    };
    try {
      await applyLifecycleCommand(
        lifecycleClient({ rpcError: { code: "XX000", message: "secret SQL" } })
          .db,
        { ...cancel, reason: "private member reason" },
      );
      const output = JSON.stringify(entries);
      assert.match(output, /cancel/);
      assert.match(output, /XX000/);
      assert.doesNotMatch(output, /secret SQL|private member reason/);
      assert.ok(!output.includes(ids.actor));
    } finally {
      console.error = saved;
    }
  });
});
describe("PR4 queue presentation", () => {
  it("shows truthful empty and manual-expiry states", () => {
    const html = renderToStaticMarkup(
      React.createElement(FulfillmentView, {
        data: {
          rows: [],
          detail: null,
          detailMissing: false,
          nextCursor: null,
          query: { state: "overdue" },
        },
      }),
    );
    assert.match(html, /No requests in this view/);
    assert.match(html, /No scheduled worker/);
    assert.match(html, /deadline alone does not release/);
  });
  it("escapes snapshot text and keeps staff-only member references on the guarded desk", () => {
    const record = {
      ...row,
      user_id: ids.peer,
      terms_snapshot: {
        item: "<script>bad()</script>",
        variant: "Small",
        vc_price: 30,
        terms_version: 1,
        hold_duration: "1 day",
        collection_window: "Window",
        cancellation_terms: "Cancel",
        exchange_rules: "Agree",
      },
    };
    const html = renderToStaticMarkup(
      React.createElement(FulfillmentView, {
        data: {
          rows: [record],
          detail: null,
          detailMissing: false,
          nextCursor: null,
          query: { state: "open" },
        },
      }),
    );
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /Member reference/);
  });
});

describe("PR4 reviewed navigation", () => {
  for (const state of ["open", "overdue", "closed"] as const) {
    it(`preserves ${state} and the active page when opening a receipt`, () => {
      const before = `${row.created_at}~${ids.reservation}`;
      const html = renderToStaticMarkup(
        React.createElement(FulfillmentView, {
          data: {
            rows: [{ ...row, user_id: ids.peer }],
            detail: null,
            detailMissing: false,
            nextCursor: null,
            query: { state, before },
          },
        }),
      );
      const href = fulfillmentHref(ids.reservation, { state, before });
      assert.ok(html.includes(href.replaceAll("&", "&amp;")));
      const url = new URL(href, "https://test.local");
      assert.equal(url.searchParams.get("reservation"), ids.reservation);
      assert.equal(url.searchParams.get("state"), state);
      assert.equal(url.searchParams.get("before"), before);
    });
  }
  it("omits an absent queue cursor", () => {
    const url = new URL(
      fulfillmentHref(ids.reservation, { state: "closed" }),
      "https://test.local",
    );
    assert.equal(url.searchParams.get("state"), "closed");
    assert.equal(url.searchParams.has("before"), false);
  });
  it("returns login to the exact managed receipt and substitution page", () => {
    const input = {
      reservation: ids.reservation,
      variantsBefore: `${row.created_at}~${ids.reservation}`,
    };
    const login = new URL(managementLoginHref(input), "https://test.local");
    const back = new URL(
      login.searchParams.get("returnTo")!,
      "https://test.local",
    );
    assert.equal(back.pathname, "/rewards/reservations/manage");
    assert.equal(back.searchParams.get("reservation"), input.reservation);
    assert.equal(back.searchParams.get("variantsBefore"), input.variantsBefore);
  });
  it("rejects unvalidated return targets", () => {
    for (const input of [
      { reservation: "https://evil.test" },
      { reservation: ids.reservation, returnTo: "https://evil.test" },
      { reservation: [ids.reservation] },
    ]) {
      const login = new URL(managementLoginHref(input), "https://test.local");
      assert.equal(login.searchParams.get("returnTo"), "/rewards/reservations");
    }
  });
});

it("preserves the rendered verified ID instead of deriving the latest substitute on submission", async () => {
  const { db, requests } = lifecycleClient({
    role: "rewards_custodian",
    own: false,
    rows: [{ ...row, substitute_variant_id: ids.otherVariant }],
  });
  await applyLifecycleCommand(db, fulfill);
  assert.equal(
    requests.find((r) => r.url.pathname.includes("/rpc/"))?.body
      ?.p_verified_variant_id,
    ids.variant,
  );
});

describe("PR4 proxy context contract", () => {
  it("preserves validated receipt, filters and cursors", () => {
    const cursor = `${row.created_at}~${ids.reservation}`;
    for (const [path, query] of [
      [
        "/rewards/reservations/manage",
        { reservation: ids.reservation, variantsBefore: cursor },
      ],
      [
        "/rewards/fulfillment",
        { reservation: ids.reservation, state: "closed", before: cursor },
      ],
    ] as const) {
      const result = rewardLoginReturnTo(path, new URLSearchParams(query));
      assert.equal(
        new URL(result, "https://local.test").searchParams.get("reservation"),
        ids.reservation,
      );
    }
  });
  it("rejects injected targets, duplicate parameters and invalid context", () => {
    for (const query of [
      "reservation=bad",
      "returnTo=https://evil.test",
      `reservation=${ids.reservation}&reservation=${ids.peer}`,
      `reservation=${ids.reservation}&before=invalid`,
    ]) {
      assert.equal(
        rewardLoginReturnTo(
          "/rewards/reservations/manage",
          new URLSearchParams(query),
        ),
        "/rewards/reservations/manage",
      );
    }
    assert.equal(
      rewardLoginReturnTo(
        "/settings",
        new URLSearchParams("returnTo=//evil.test"),
      ),
      "/settings",
    );
  });
});

it("sanitizes a failed owned-item resolution and does not issue an unscoped option query", async () => {
  const { db, requests } = lifecycleClient({
    originalMissing: true,
    rpcError: { code: "XX000", message: "private database details" },
  });
  const result = await loadMemberLifecycle(db, {
    reservation: ids.reservation,
  });
  assert.equal(result.ok, false);
  assert.ok(!JSON.stringify(result).includes("private database details"));
  assert.ok(
    !requests.some(
      ({ url }) =>
        url.pathname.endsWith("reward_variants") && !url.searchParams.has("id"),
    ),
  );
});

it("loads owner-scoped stock suspension independently of hidden catalogue metadata", async () => {
  const { db, requests } = lifecycleClient({
    originalMissing: true,
    stockSuspended: true,
  });
  const result = await loadMemberLifecycle(db, {
    reservation: ids.reservation,
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.original, null);
    assert.equal(result.data.stockSuspended, true);
    assert.equal(result.data.originalStockSuspended, true);
  }
  assert.deepEqual(
    requests.find((r) =>
      r.url.pathname.endsWith("get_reservation_stock_suspension"),
    )?.body,
    { p_reservation_id: ids.reservation },
  );
});
it("fails closed when owner-scoped stock status cannot be verified", async () => {
  const { db } = lifecycleClient({ fail: "stock_suspension" });
  assert.equal(
    (await loadMemberLifecycle(db, { reservation: ids.reservation })).ok,
    false,
  );
});

it("distinguishes suspended substitute from a hidden but unsuspended original", async () => {
  const { db } = lifecycleClient({
    originalMissing: true,
    stockSuspended: true,
    originalStockSuspended: false,
  });
  const result = await loadMemberLifecycle(db, {
    reservation: ids.reservation,
  });
  assert.ok(result.ok);
  assert.equal(result.data.stockSuspended, true);
  assert.equal(result.data.originalStockSuspended, false);
});
