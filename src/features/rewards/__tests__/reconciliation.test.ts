import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reconciliationInput,
  stockSnapshot,
  reconciliationQuery,
  reconciliationRecordQuery,
} from "../types/reconciliation";
import { submitReconciliation } from "../queries/submit-reconciliation";
import {
  inventoryLoginHref,
  inventorySavedHref,
  reconciliationHref,
  reconciliationRecordHref,
} from "../utils/inventory";
import { lifecycleClient, lifecycleIds as ids } from "./fulfillment-fixtures";
const snapshot = {
  received_qty: 10,
  reserved_qty: 1,
  fulfilled_qty: 2,
  quarantined_qty: 1,
};
const count = {
  op: "count",
  requestId: ids.reservation,
  variantId: ids.variant,
  observed: 7,
  notes: "Counted actual stock",
  expectedSnapshot: snapshot,
};
test("Counts and correction proposals reject invalid, forged and unreviewed inputs", () => {
  assert.ok(reconciliationInput.safeParse(count).success);
  for (const value of [
    { ...count, observed: -1 },
    { ...count, observed: 1.2 },
    { ...count, actorId: ids.actor },
    { ...count, expectedSnapshot: { ...snapshot, received_qty: Infinity } },
    { ...count, notes: " " },
  ])
    assert.ok(!reconciliationInput.safeParse(value).success);
  const adjustment = {
    op: "adjustment",
    requestId: ids.reservation,
    variantId: ids.variant,
    kind: "count_correction",
    quantity: -1,
    notes: "Shortage",
    expectedSnapshot: snapshot,
    countId: ids.reservation,
  };
  assert.ok(reconciliationInput.safeParse(adjustment).success);
  for (const value of [
    { ...adjustment, quantity: 0 },
    { ...adjustment, countId: undefined },
    { ...adjustment, kind: "quarantine", quantity: -1 },
    { ...adjustment, approvalStatus: "approved" },
  ])
    assert.ok(!reconciliationInput.safeParse(value).success);
});
test("Independent checks require explicit boolean decisions, notes and consent", () => {
  const check = {
    op: "stock_check",
    adjustmentId: ids.reservation,
    confirm: false,
    notes: "Rejected",
    reviewed: true,
  };
  assert.ok(reconciliationInput.safeParse(check).success);
  for (const value of [
    { ...check, confirm: null },
    { ...check, reviewed: false },
    { ...check, notes: " " },
    { ...check, checkedBy: ids.actor },
  ])
    assert.ok(!reconciliationInput.safeParse(value).success);
});
test("Snapshot extracts authoritative counter fields only", () => {
  assert.deepEqual(
    stockSnapshot({ ...snapshot, available_qty: 6 } as typeof snapshot),
    snapshot,
  );
});
test("Creating a count uses the session actor and exact counter snapshot", async () => {
  const { db, requests } = reconciliationClient({
    role: "rewards_custodian",
    rpcData: ids.reservation,
  });
  assert.equal((await submitReconciliation(db, count)).ok, true);
  assert.deepEqual(
    requests.find((r) => r.url.pathname.includes("/rpc/"))?.body,
    {
      p_request_id: ids.reservation,
      p_variant_id: ids.variant,
      p_observed: 7,
      p_reason: "Counted actual stock",
      p_expected_snapshot: snapshot,
    },
  );
});
test("Finance and scoped custody cannot create counts; finance can check independently", async () => {
  for (const config of [
    { role: "finance_lead" as const },
    { role: "rewards_custodian" as const, scope: "cohort" as const },
  ]) {
    const { db, requests } = reconciliationClient(config);
    assert.equal((await submitReconciliation(db, count)).ok, false);
    assert.equal(
      requests.some((r) => r.url.pathname.includes("/rpc/")),
      false,
    );
  }
  const { db, requests } = reconciliationClient({ role: "finance_lead" });
  assert.equal(
    (
      await submitReconciliation(db, {
        op: "count_check",
        countId: ids.reservation,
        notes: "Independent check",
        reviewed: true,
      })
    ).ok,
    true,
  );
  assert.ok(
    requests.some((r) => r.url.pathname.endsWith("reconcile_stock_count")),
  );
});
test("Approval and stale-stock failures never expose raw database diagnostics", async () => {
  for (const code of ["P6002", "P6004", "P6005", "P6006", "XX000"]) {
    const { db } = reconciliationClient({
      role: "rewards_custodian",
      rpcError: { code, message: "private SQL and raw evidence" },
    });
    const result = await submitReconciliation(db, count);
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes("private SQL"));
  }
});
test("Reconciliation return URLs retain request IDs and independent history cursors", () => {
  const request = {
    variant: ids.variant,
    kind: "count",
    request: ids.reservation,
  };
  const url = new URL(
    inventoryLoginHref("reconcile_record", request),
    "https://test.local",
  );
  const back = new URL(url.searchParams.get("returnTo")!, "https://test.local");
  assert.equal(back.pathname, "/rewards/inventory/reconcile/record");
  assert.equal(back.searchParams.get("request"), ids.reservation);
  const cursor = `2026-12-05T10:00:00.000Z~${ids.reservation}`;
  const href = `/rewards/inventory/reconcile?${new URLSearchParams({ variant: ids.variant, countsBefore: cursor })}`;
  assert.equal(inventorySavedHref(href, ids.variant), href);
  assert.ok(
    !reconciliationQuery.safeParse({
      variant: ids.variant,
      countsBefore: "0),id.gt.0",
    }).success,
  );
});

function reconciliationClient(
  config: {
    role?: string;
    scope?: string;
    rpcData?: unknown;
    rpcError?: { code: string; message: string };
  } = {},
) {
  const source = lifecycleClient(config);
  const requests: { url: URL; body: Record<string, unknown> | null }[] = [];
  const db = createClient<Database>(
    "http://127.0.0.1:54321",
    "unit-public-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (target, init) => {
          const url = new URL(String(target));
          requests.push({
            url,
            body: init?.body ? JSON.parse(String(init.body)) : null,
          });
          if (url.pathname.includes("/rpc/"))
            return config.rpcError
              ? Response.json(config.rpcError, { status: 400 })
              : Response.json(config.rpcData ?? null);
          const table = url.pathname.split("/").at(-1);
          return Response.json(
            table === "role_grants"
              ? [
                  {
                    id: ids.actor,
                    role: config.role,
                    scope_type: config.scope ?? "global",
                    scope_id:
                      config.scope && config.scope !== "global"
                        ? ids.item
                        : null,
                    valid_from: "2020-01-01",
                    valid_until: null,
                  },
                ]
              : [],
          );
        },
      },
    },
  );
  db.auth.getUser = source.db.auth.getUser;
  return { db, requests };
}

test("Count and adjustment forms retain both history cursors after save", () => {
  const cursor = `2026-12-01T00:00:00Z~${ids.reservation}`;
  const q = {
    variant: ids.variant,
    countsBefore: cursor,
    adjustmentsBefore: cursor,
  };
  const read = (href: string) =>
    Object.fromEntries(new URL(href, "https://inventory.local").searchParams);
  for (const kind of ["count", "adjustment"] as const) {
    const entry = reconciliationRecordQuery.parse(
      read(reconciliationRecordHref(q, kind)),
    );
    const form = reconciliationRecordQuery.parse(
      read(reconciliationRecordHref(entry, kind, ids.reservation)),
    );
    assert.equal(form.request, ids.reservation);
    assert.equal(
      inventorySavedHref(reconciliationHref(form), ids.variant),
      reconciliationHref(q),
    );
    assert.equal(
      inventorySavedHref(reconciliationHref(form), ids.otherVariant),
      reconciliationHref({ variant: ids.otherVariant }),
    );
  }
  assert.equal(
    inventorySavedHref(
      `${reconciliationHref(q)}&countsBefore=${encodeURIComponent(cursor)}`,
    ),
    "/rewards/inventory",
  );
  assert.equal(inventorySavedHref("http://["), "/rewards/inventory");
});
