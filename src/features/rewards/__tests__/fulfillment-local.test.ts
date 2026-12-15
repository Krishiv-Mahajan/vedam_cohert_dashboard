import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { applyLifecycleCommand } from "../queries/apply-lifecycle-command";
import {
  loadFulfillmentDesk,
  loadMemberLifecycle,
} from "../queries/load-fulfillment";
const id = "19100000-0000-4000-8000-000000000001";

describe(
  "PR4 live local Auth/API boundaries",
  { skip: process.env.RUN_LOCAL_FULFILLMENT_TESTS !== "1" },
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
      const email = `fulfillment-${randomBytes(8).toString("hex")}@test.local`;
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
    it("rejects a genuine unauthenticated API client", async () => {
      const result = await loadFulfillmentDesk(anon, {});
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "unauthenticated");
    });
    it("does not treat a real authenticated account as a Rewards member without grants/membership", async () => {
      assert.equal((await caller.auth.getUser()).data.user?.id, userId);
      const result = await applyLifecycleCommand(caller, {
        operation: "ready",
        reservationId: id,
      });
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "forbidden");
    });
    it("rejects a genuine unadmitted session on direct request history", async () => {
      const result = await loadMemberLifecycle(caller, { reservation: id });
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "forbidden");
    });
    it("denies direct Data API lifecycle commands without member/custodian authority", async () => {
      const checks = await Promise.all([
        caller.rpc("mark_reservation_ready", { p_reservation_id: id }),
        caller.rpc("fulfill_reservation", {
          p_reservation_id: id,
          p_verification_note: "Fixture check",
          p_verified_variant_id: id,
          p_member_acknowledged: true,
        }),
        caller.rpc("agree_to_substitute", {
          p_reservation_id: id,
          p_substitute_variant_id: id,
        }),
        caller.rpc("release_reservation", {
          p_reservation_id: id,
          p_reason: "Fixture cancellation",
          p_outcome: "cancelled",
        }),
      ]);
      for (const result of checks) assert.equal(result.error?.code, "42501");
    });
  },
);
