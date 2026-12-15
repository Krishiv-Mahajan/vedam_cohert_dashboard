import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { submitReconciliation } from "../queries/submit-reconciliation";

describe(
  "PR6 live local Auth boundary",
  { skip: process.env.RUN_LOCAL_RECONCILIATION_TESTS !== "1" },
  () => {
    let admin: SupabaseClient<Database>;
    let caller: SupabaseClient<Database>;
    let anon: SupabaseClient<Database>;
    let userId: string | undefined;
    before(async () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
      const secret = process.env.SUPABASE_SERVICE_ROLE_KEY!;
      assert.ok(url && key && secret);
      const target = new URL(url);
      assert.ok(
        target.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(target.hostname) &&
          target.port === "54321",
        "Fixture creation is restricted to the local stack",
      );
      const options = {
        auth: { persistSession: false, autoRefreshToken: false },
      };
      // Admin credentials are used only for creating/deleting the temporary Auth fixture.
      admin = createClient<Database>(url, secret, options);
      caller = createClient<Database>(url, key, options);
      anon = createClient<Database>(url, key, options);
      const email = `reconciliation-${randomBytes(8).toString("hex")}@test.local`;
      const password = randomBytes(24).toString("base64url");
      const created = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      assert.equal(created.error, null);
      userId = created.data.user?.id;
      assert.ok(userId);
      assert.equal(
        (await caller.auth.signInWithPassword({ email, password })).error,
        null,
      );
    });
    after(async () => {
      if (caller) await caller.auth.signOut();
      if (userId)
        assert.equal((await admin.auth.admin.deleteUser(userId)).error, null);
    });
    const request = {
      op: "count",
      requestId: "60000000-0000-4000-8000-000000000001",
      variantId: "42000000-0000-4000-8000-000000000001",
      observed: 0,
      notes: "Denied fixture",
      expectedSnapshot: {
        received_qty: 0,
        reserved_qty: 0,
        fulfilled_qty: 0,
        quarantined_qty: 0,
      },
    };
    it("rejects unauthenticated and genuine unprivileged accounts before command dispatch", async () => {
      assert.equal((await submitReconciliation(anon, request)).ok, false);
      assert.equal((await caller.auth.getUser()).data.user?.id, userId);
      assert.equal((await submitReconciliation(caller, request)).ok, false);
    });
    it("database RPC denies unprivileged caller even without application checks", async () => {
      const result = await caller.rpc("record_stock_count", {
        p_request_id: request.requestId,
        p_variant_id: request.variantId,
        p_observed: 0,
        p_reason: "Denied fixture",
        p_expected_snapshot: request.expectedSnapshot,
      });
      assert.equal(result.error?.code, "42501");
      const suspension = await caller.rpc("get_reservation_stock_suspension", {
        p_reservation_id: request.requestId,
      });
      assert.equal(suspension.error?.code, "42501");
    });
    it("RLS hides physical observations and protected inventory history", async () => {
      const receipts = await caller
        .from("inventory_counts")
        .select("id")
        .limit(1);
      assert.equal(receipts.error, null);
      assert.deepEqual(receipts.data, []);
      const totals = await caller.rpc("get_inventory_item_totals", {
        p_item_id: request.variantId,
      });
      assert.equal(totals.error, null);
      assert.deepEqual(totals.data, []);
      const movements = await caller
        .from("stock_movements")
        .select("id::text")
        .limit(1);
      assert.equal(movements.error, null);
      assert.deepEqual(movements.data, []);
    });
  },
);
