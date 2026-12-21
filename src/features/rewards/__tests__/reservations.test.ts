import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createClient,
  AuthSessionMissingError,
  type User,
} from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { submitReservation } from "../queries/submit-reservation";
import { loadOwnReservations } from "../queries/load-own-reservations";
import { reviewedSnapshot } from "../utils/reservations";
import {
  ReservationsView,
  ReservationReceipt,
} from "../components/reservations-view";
import {
  reserveInputSchema,
  type ReservationRecord,
} from "../types/reservations";
import {
  sampleCatalogueDetail as detail,
  catalogueIds as ids,
  catalogueTime as at,
} from "./catalogue-fixtures";
const requestId = "19000000-0000-4000-8000-000000000001";
const receiptId = "19100000-0000-4000-8000-000000000001";
const snapshot = reviewedSnapshot(detail)!;
const input = {
  variantId: ids.variant,
  requestId,
  expectedSnapshot: snapshot,
  acceptedTerms: true,
};
const row: ReservationRecord = {
  id: receiptId,
  request_id: requestId,
  variant_id: ids.variant,
  vc_price: 30,
  terms_snapshot: snapshot,
  status: "reserved",
  expires_at: "2020-01-01T00:00:00Z",
  created_at: at,
  closed_at: null,
  close_reason: null,
};
function client(
  options: {
    anonymous?: boolean;
    staff?: boolean;
    failure?: string;
    rpcError?: { code: string; message: string };
    throwRpc?: boolean;
    rows?: ReservationRecord[];
    balanceError?: boolean;
  } = {},
) {
  const requests: Array<{ url: URL; body: Record<string, unknown> | null }> =
    [];
  const db = createClient<Database>("http://127.0.0.1:54321", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (target, init) => {
        const url = new URL(String(target));
        requests.push({
          url,
          body: init?.body ? JSON.parse(String(init.body)) : null,
        });
        const name = url.pathname.split("/").at(-1);
        if (name === "reserve_reward_confirmed") {
          if (options.throwRpc) throw new Error("sensitive account data");
          return options.rpcError
            ? Response.json(options.rpcError, { status: 400 })
            : Response.json(receiptId);
        }
        if (
          name === options.failure ||
          (name === "wallet_balances" && options.balanceError)
        )
          return Response.json(
            { code: "XX000", message: "sensitive SQL and account data" },
            { status: 500 },
          );
        const records = options.rows ?? [row];
        const values: Record<string, unknown> = {
          cohort_memberships: options.staff
            ? []
            : [
                {
                  id: ids.user,
                  cohort_id: ids.item,
                  status: "active",
                  academic_year: 1,
                },
              ],
          role_grants: options.staff
            ? [
                {
                  id: ids.user,
                  role: "mentor",
                  scope_type: "global",
                  scope_id: null,
                  valid_until: null,
                },
              ]
            : [],
          reward_reservations:
            url.searchParams.has("id") || url.searchParams.has("request_id")
              ? (records[0] ?? null)
              : records,
          vc_holds: [
            { reservation_id: receiptId, amount: 30, status: "active" },
          ],
          wallet_balances: { vc_available: 70 },
        };
        return Response.json(values[name!] ?? null);
      },
    },
  });
  db.auth.getUser = async () =>
    options.anonymous
      ? { data: { user: null }, error: new AuthSessionMissingError() }
      : {
          data: {
            user: {
              id: ids.user,
              aud: "authenticated",
              app_metadata: {},
              user_metadata: {},
              created_at: at,
            } as User,
          },
          error: null,
        };
  return { db, requests };
}
describe("F19 confirmation boundaries", () => {
  it("requires explicit consent and rejects owner, wallet, price and unknown fields", async () => {
    for (const value of [
      { ...input, acceptedTerms: false },
      { ...input, userId: ids.user },
      { ...input, walletId: ids.item },
      { ...input, price: 1 },
      { ...input, requestId: "bad" },
      { ...input, variantId: ids.variant + ",status.eq.published" },
    ]) {
      const { db, requests } = client();
      assert.equal((await submitReservation(db, value)).ok, false);
      assert.equal(requests.length, 0);
    }
    assert.equal(reserveInputSchema.safeParse(input).success, true);
  });
  it("denies anonymous and unrelated staff before any command", async () => {
    for (const config of [{ anonymous: true }, { staff: true }]) {
      const { db, requests } = client(config);
      assert.equal((await submitReservation(db, input)).ok, false);
      assert.ok(!requests.some((r) => r.url.pathname.includes("/rpc/")));
    }
  });
  it("fails closed on authorization errors without sending confirmation", async () => {
    const { db, requests } = client({ failure: "cohort_memberships" });
    const result = await submitReservation(db, input);
    assert.equal(result.ok, false);
    assert.doesNotMatch(JSON.stringify(result), /sensitive|SQL/);
    assert.ok(!requests.some((r) => r.url.pathname.includes("/rpc/")));
  });
  it("sends the same request ID and exact terms on retry with no actor or direct writes", async () => {
    const { db, requests } = client();
    assert.deepEqual(await submitReservation(db, input), {
      ok: true,
      reservationId: receiptId,
    });
    await submitReservation(db, input);
    const commands = requests.filter((r) => r.url.pathname.includes("/rpc/"));
    assert.equal(commands.length, 2);
    for (const request of commands)
      assert.deepEqual(request.body, {
        p_variant_id: ids.variant,
        p_request_id: requestId,
        p_expected_snapshot: snapshot,
      });
  });
  for (const [code, message, expected] of [
    ["P1901", "private details", "changed"],
    ["P1902", "private intent", "changed"],
    ["42501", "private owner", "forbidden"],
    ["P0001", "Sold out", "sold_out"],
    ["P0001", "Insufficient available VC", "insufficient_vc"],
    [
      "P0001",
      "Blocked: policy decision D12 (private title) is unresolved",
      "policy_blocked",
    ],
    ["XX000", "private connection string", "uncertain"],
  ])
    it(`classifies ${code}/${expected} without returning raw diagnostics`, async () => {
      const { db } = client({ rpcError: { code, message } });
      const result = await submitReservation(db, input);
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, expected);
      assert.doesNotMatch(JSON.stringify(result), /private/);
    });
  it("unknown transport failures retain recovery guidance and never invent success", async () => {
    const result = await submitReservation(
      client({ throwRpc: true }).db,
      input,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, "uncertain");
      assert.match(result.message, /same request ID/);
    }
  });
});
describe("F19 own request history", () => {
  it("rejects forged owners and invalid cursor filters before reads", async () => {
    for (const input of [
      { user_id: ids.user },
      { before: "x),user_id.neq.null" },
      { reservation: receiptId, request: requestId },
    ]) {
      const { db, requests } = client();
      assert.equal((await loadOwnReservations(db, input)).ok, false);
      assert.equal(requests.length, 0);
    }
  });
  it("denies direct history routes to anonymous and unrelated staff", async () => {
    for (const config of [{ anonymous: true }, { staff: true }])
      assert.equal(
        (await loadOwnReservations(client(config).db, {})).ok,
        false,
      );
  });
  it("scopes list, selected receipt and balance to the session; holds to owned receipt IDs", async () => {
    const { db, requests } = client();
    const result = await loadOwnReservations(db, { reservation: receiptId });
    assert.equal(result.ok, true);
    for (const { url } of requests.filter((r) =>
      ["reward_reservations", "wallet_balances"].some((t) =>
        r.url.pathname.endsWith(t),
      ),
    ))
      assert.equal(url.searchParams.get("user_id"), `eq.${ids.user}`);
    assert.equal(
      requests
        .find((r) => r.url.pathname.endsWith("vc_holds"))
        ?.url.searchParams.get("reservation_id"),
      `in.(${receiptId})`,
    );
    assert.ok(
      !requests.some((r) =>
        r.url.searchParams.get("select")?.includes("fulfilled_by"),
      ),
    );
  });
  it("recovers by durable request ID under the same own-user filter", async () => {
    const { db, requests } = client();
    await loadOwnReservations(db, { request: requestId });
    assert.ok(
      requests.some(
        (r) =>
          r.url.searchParams.get("request_id") === `eq.${requestId}` &&
          r.url.searchParams.get("user_id") === `eq.${ids.user}`,
      ),
    );
  });
  it("does not disclose whether a missing selected receipt belongs to another account", async () => {
    const result = await loadOwnReservations(client({ rows: [] }).db, {
      reservation: receiptId,
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.detail, null);
      assert.equal(result.data.detailMissing, true);
      assert.equal(result.data.holds.length, 0);
    }
  });
  it("retains microsecond pagination and uses the last displayed row rather than sentinel", async () => {
    const rows = Array.from({ length: 26 }, (_, index) => ({
      ...row,
      id: `19100000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    }));
    const result = await loadOwnReservations(client({ rows }).db, {});
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.rows.length, 25);
      assert.equal(result.data.nextCursor, `${at}~${rows[24].id}`);
    }
  });
  it("keeps unknown balances unknown and denies partial success when holds cannot load", async () => {
    const result = await loadOwnReservations(
      client({ balanceError: true }).db,
      {},
    );
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.data.availableVc, null);
    assert.equal(
      (await loadOwnReservations(client({ failure: "vc_holds" }).db, {})).ok,
      false,
    );
  });
});
describe("F19 sanitized history diagnostics", () => {
  it("records operation/code without SQL, query text or account identifiers", async () => {
    const records: unknown[][] = [];
    const saved = console.error;
    console.error = (...args: unknown[]) => {
      records.push(args);
    };
    try {
      await loadOwnReservations(
        client({ failure: "reward_reservations" }).db,
        {},
      );
      const output = JSON.stringify(records);
      assert.match(output, /history/);
      assert.match(output, /XX000/);
      for (const secret of ["sensitive SQL", ids.user, requestId])
        assert.ok(!output.includes(secret));
    } finally {
      console.error = saved;
    }
  });
});
describe("F19 receipt rendering", () => {
  it("shows agreed snapshot, actual hold state and expiry without inventing a release/debit", () => {
    const html = renderToStaticMarkup(
      React.createElement(ReservationReceipt, {
        row,
        hold: { reservation_id: receiptId, amount: 30, status: "active" },
      }),
    );
    assert.match(html, /Cohort T-shirt/);
    assert.match(html, /VC hold: 30 VC — active/);
    assert.match(html, /passed deadline alone does not release/);
    assert.match(html, /confirmed fulfillment/);
  });
  it("escapes stored text and never replaces missing snapshot/hold data with current catalogue values", () => {
    const bad = {
      ...row,
      terms_snapshot: { ...snapshot, item: "<script>private()</script>" },
    };
    const html = renderToStaticMarkup(
      React.createElement(ReservationReceipt, { row: bad, hold: undefined }),
    );
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /hold record unavailable/);
    const missing = renderToStaticMarkup(
      React.createElement(ReservationReceipt, {
        row: { ...row, terms_snapshot: {} },
        hold: undefined,
      }),
    );
    assert.match(missing, /No current terms have been substituted/);
  });
  it("renders a truthful empty/history recovery state", () => {
    const html = renderToStaticMarkup(
      React.createElement(ReservationsView, {
        data: {
          rows: [],
          detail: null,
          detailMissing: true,
          holds: [],
          nextCursor: null,
          availableVc: null,
          query: { request: requestId },
        },
      }),
    );
    assert.match(html, /No reservation was found for this account/);
    assert.match(html, /Current available VC: Unavailable/);
  });
});
