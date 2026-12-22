import { test } from "node:test";
import assert from "node:assert/strict";
import {
  inventoryInput,
  inventoryDraftQuerySchema,
  inventoryRecordQuerySchema,
} from "../types/inventory";
import {
  inventoryAccess,
  movementCursor,
  inventoryHref,
  inventoryDraftHref,
  inventoryRecordHref,
  inventoryWorkspaceQuery,
  inventorySavedHref,
  inventoryLoginHref,
} from "../utils/inventory";
import { submitInventory } from "../queries/submit-inventory";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
const id = "50000000-0000-4000-8000-000000000001";
const base = {
  op: "delivery",
  requestId: id,
  variantId: id,
  delivered: 10,
  accepted: 6,
  damaged: 2,
  notes: "Inspected",
};
const auth: UserAuthorizationResult = {
  isAuthorized: true,
  isStudent: false,
  isStaff: true,
  cohortMemberships: [],
  activeRoles: [],
};
test("Counts must be exact nonnegative integers and fit delivered", () => {
  assert.ok(inventoryInput.safeParse(base).success);
  for (const input of [
    { ...base, accepted: 11 },
    { ...base, damaged: -1 },
    { ...base, delivered: 2.5 },
    { ...base, delivered: 2147483648 },
    { ...base, notes: " " },
    { ...base, receivedBy: id },
  ])
    assert.ok(!inventoryInput.safeParse(input).success);
});
test("Unknown price stays absent and zero price is rejected", () => {
  const draft = {
    op: "new_item",
    requestId: id,
    sku: "T-S",
    label: "Small",
    name: "T-shirt",
  };
  assert.ok(inventoryInput.safeParse(draft).success);
  for (const price of [0, -1, 0.5, NaN, Infinity])
    assert.ok(!inventoryInput.safeParse({ ...draft, price }).success);
});
test("Publication and checking need explicit consent and decision", () => {
  for (const op of ["publish", "check"]) {
    const v =
      op === "publish"
        ? { op, variantId: id, termsId: id, expectedPrice: 25 }
        : { op, receiptId: id, confirm: false, notes: "Check" };
    assert.ok(!inventoryInput.safeParse(v).success);
    assert.ok(inventoryInput.safeParse({ ...v, reviewed: true }).success);
  }
  assert.ok(
    !inventoryInput.safeParse({
      op: "check",
      receiptId: id,
      confirm: null,
      notes: "Check",
      reviewed: true,
    }).success,
  );
});
test("Proposal costs are finite exact cents", () => {
  for (const unitCost of [0, 12.34, 9999999999.99])
    assert.ok(
      inventoryInput.safeParse({
        op: "plan",
        requestId: id,
        variantId: id,
        quantity: 0,
        unitCost,
      }).success,
    );
  for (const unitCost of [1.234, NaN, Infinity, -1, 10000000000])
    assert.ok(
      !inventoryInput.safeParse({
        op: "plan",
        requestId: id,
        variantId: id,
        quantity: 1,
        unitCost,
      }).success,
    );
});
test("Inventory requires precise global capability", () => {
  const role = (
    role: "rewards_custodian" | "finance_lead" | "platform_admin",
    scope_type: "global" | "cohort" = "global",
  ) => ({
    ...auth,
    activeRoles: [
      { id, role, scope_type, scope_id: scope_type === "global" ? null : id },
    ],
  });
  assert.deepEqual(inventoryAccess(role("rewards_custodian")), {
    manage: true,
    receive: true,
  });
  assert.deepEqual(inventoryAccess(role("finance_lead")), {
    manage: true,
    receive: false,
  });
  assert.equal(
    inventoryAccess(role("rewards_custodian", "cohort")).manage,
    false,
  );
  assert.equal(inventoryAccess(role("platform_admin")).manage, false);
  assert.equal(
    inventoryAccess({ ...role("rewards_custodian"), error: "failed" }).manage,
    false,
  );
});
test("Movement cursors preserve bigint precision and reject syntax", () => {
  assert.equal(movementCursor("9007199254740993"), "9007199254740993");
  assert.equal(movementCursor("9223372036854775807"), "9223372036854775807");
  for (const v of [
    "9223372036854775808",
    "0",
    "-1",
    "1.2",
    "1),id.gt.0",
    ["1"],
    undefined,
  ])
    assert.equal(movementCursor(v), undefined);
});
function client(
  role = "rewards_custodian",
  scope = "global",
  rpcError: object | null = null,
  throws = false,
) {
  const calls: { name: string; args: unknown }[] = [];
  const db = {
    auth: { getUser: async () => ({ data: { user: { id } }, error: null }) },
    from: (table: string) => {
      const result = {
        data:
          table === "role_grants"
            ? [
                {
                  id,
                  role,
                  scope_type: scope,
                  scope_id: scope === "global" ? null : id,
                  valid_from: "2020-01-01",
                  valid_until: null,
                  status: "active",
                },
              ]
            : [],
        error: null,
      };
      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        lte: () => query,
        then: (resolve: (v: unknown) => void) =>
          Promise.resolve(result).then(resolve),
      };
      return query;
    },
    rpc: async (name: string, args: unknown) => {
      calls.push({ name, args });
      if (throws) throw Error("private details");
      return { data: id, error: rpcError };
    },
  };
  return { db: db as unknown as SupabaseClient<Database>, calls };
}
test("Validated delivery forwards only scoped RPC inputs", async () => {
  const c = client();
  assert.equal((await submitInventory(c.db, base)).ok, true);
  assert.deepEqual(c.calls, [
    {
      name: "record_inventory_delivery",
      args: {
        p_request_id: id,
        p_variant_id: id,
        p_delivered: 10,
        p_accepted: 6,
        p_damaged: 2,
        p_inspection_notes: "Inspected",
      },
    },
  ]);
});
test("Actor spoofing, finance delivery and scoped roles never call RPC", async () => {
  for (const c of [
    client("finance_lead"),
    client("rewards_custodian", "cohort"),
  ]) {
    assert.equal((await submitInventory(c.db, base)).ok, false);
    assert.equal(c.calls.length, 0);
  }
  const c = client();
  assert.equal(
    (await submitInventory(c.db, { ...base, actorId: id })).ok,
    false,
  );
  assert.equal(c.calls.length, 0);
});
test("Unknown RPC errors and network failures do not expose diagnostics", async () => {
  for (const c of [
    client("rewards_custodian", "global", {
      code: "XX000",
      message: "private details",
    }),
    client("rewards_custodian", "global", null, true),
  ]) {
    const result = await submitInventory(c.db, base);
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes("private details"));
    assert.match(JSON.stringify(result), /retry/i);
  }
});

test("Opening another SKU preserves list position and clears foreign history cursors", () => {
  const next = "50000000-0000-4000-8000-000000000002";
  const url = new URL(
    inventoryHref(
      {
        variant: id,
        after: "Shirt & size ? L",
        before: "9007199254740993",
        receipts: id,
      },
      { variant: next },
    ),
    "https://test.local",
  );
  assert.equal(url.searchParams.get("after"), "Shirt & size ? L");
  assert.equal(url.searchParams.get("variant"), next);
  assert.equal(url.searchParams.has("before"), false);
  assert.equal(url.searchParams.has("receipts"), false);
});
test("Opening the same SKU retains all independent pagination positions", () => {
  const current = {
    variant: id,
    after: "SKU-50",
    before: "9007199254740993",
    receipts: id,
  };
  assert.equal(inventoryHref(current, { variant: id }), inventoryHref(current));
  assert.equal(
    new URL(
      inventoryHref(current, { after: "SKU-100" }),
      "https://test.local",
    ).searchParams.get("before"),
    current.before,
  );
});
test("First-page links clear only their own cursor", () => {
  const current = {
    variant: id,
    after: "SKU-50",
    before: "9007199254740993",
    receipts: id,
  };
  for (const key of ["after", "before", "receipts"] as const) {
    const url = new URL(
      inventoryHref(current, { [key]: undefined }),
      "https://test.local",
    );
    assert.equal(url.searchParams.has(key), false);
    for (const other of ["variant", "after", "before", "receipts"] as const)
      if (other !== key)
        assert.equal(url.searchParams.get(other), current[other]);
  }
});
test("Successful saves return to the selected SKU with the current page", () => {
  const current = {
    variant: id,
    after: "SKU-50",
    before: "9007199254740993",
    receipts: id,
  };
  const href = inventoryHref(current);
  assert.equal(inventorySavedHref(href, id), href);
  assert.equal(inventorySavedHref(href), href);
  const created = "50000000-0000-4000-8000-000000000002";
  const saved = new URL(
    inventorySavedHref(href, created),
    "https://test.local",
  );
  assert.equal(saved.searchParams.get("after"), current.after);
  assert.equal(saved.searchParams.has("before"), false);
  assert.equal(saved.searchParams.get("variant"), created);
});
test("Login fallback preserves validated inventory pages and durable request IDs", () => {
  const cases = [
    {
      page: "workspace" as const,
      query: {
        variant: id,
        after: "SKU-50",
        before: "9007199254740993",
        receipts: id,
      },
      pathname: "/rewards/inventory",
    },
    {
      page: "draft" as const,
      query: { request: id, item: id },
      pathname: "/rewards/inventory/draft",
    },
    {
      page: "record" as const,
      query: { variant: id, kind: "delivery", request: id },
      pathname: "/rewards/inventory/record",
    },
  ];
  for (const { page, query, pathname } of cases) {
    const login = new URL(
      inventoryLoginHref(page, query),
      "https://test.local",
    );
    const target = new URL(
      login.searchParams.get("returnTo")!,
      "https://test.local",
    );
    assert.equal(target.pathname, pathname);
    for (const [key, value] of Object.entries(query))
      assert.equal(target.searchParams.get(key), value);
  }
});
test("Navigation rejects forged return targets, invalid cursors and repeated query values", () => {
  for (const query of [
    { before: "1),id.gt.0" },
    { variant: [id] },
    { variant: id, returnTo: "https://evil.test" },
  ]) {
    const login = new URL(
      inventoryLoginHref("workspace", query),
      "https://test.local",
    );
    assert.equal(login.searchParams.get("returnTo"), "/rewards/inventory");
  }
  assert.equal(
    inventorySavedHref("https://evil.test/rewards/inventory?variant=" + id),
    "/rewards/inventory",
  );
});

test("Publication forwards the reviewed price and maps stale price to refresh", async () => {
  const c = client("rewards_custodian", "global", { code: "P5004" });
  const command = { op: "publish", variantId: id, termsId: id, reviewed: true };
  for (const expectedPrice of [undefined, 0, -1, 2.5, "25"]) {
    assert.equal(
      (await submitInventory(c.db, { ...command, expectedPrice })).ok,
      false,
    );
  }
  assert.deepEqual(c.calls, []);
  const result = await submitInventory(c.db, { ...command, expectedPrice: 25 });
  assert.deepEqual(c.calls, [
    {
      name: "publish_received_merchandise",
      args: {
        p_variant_id: id,
        p_terms_id: id,
        p_expected_vc_price: 25,
      },
    },
  ]);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, /VC price changed.*Refresh/);
});

test("Inventory form links preserve workspace context across request IDs and save", () => {
  const workspace = {
    variant: id,
    after: "SKU & 50",
    before: "9007199254740993",
    receipts: id,
  };
  const savedId = "50000000-0000-4000-8000-000000000002";
  const read = (href: string) =>
    Object.fromEntries(new URL(href, "https://inventory.local").searchParams);
  for (const kind of ["plan", "delivery"] as const) {
    const entry = inventoryRecordQuerySchema.parse(
      read(inventoryRecordHref(workspace, id, kind)),
    );
    const form = inventoryRecordQuerySchema.parse(
      read(inventoryRecordHref(entry, id, kind, savedId)),
    );
    assert.deepEqual(inventoryWorkspaceQuery(form), workspace);
    assert.equal(
      inventorySavedHref(inventoryHref(inventoryWorkspaceQuery(form)), id),
      inventoryHref(workspace),
    );
  }
  for (const item of [undefined, id]) {
    const entry = inventoryDraftQuerySchema.parse(
      read(inventoryDraftHref(workspace, item)),
    );
    const form = inventoryDraftQuerySchema.parse(
      read(inventoryDraftHref(entry, item, savedId)),
    );
    assert.deepEqual(inventoryWorkspaceQuery(form), workspace);
    assert.deepEqual(
      read(
        inventorySavedHref(
          inventoryHref(inventoryWorkspaceQuery(form)),
          savedId,
        ),
      ),
      {
        variant: savedId,
        after: workspace.after,
      },
    );
  }
  assert.deepEqual(read(inventoryRecordHref(workspace, savedId, "plan")), {
    variant: savedId,
    after: workspace.after,
    kind: "plan",
  });
});
