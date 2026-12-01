import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getWalletAccess } from "../queries/get-wallet-access";
import { loadOwnWallet } from "../queries/load-own-wallet";

// Opt in with RUN_LOCAL_WALLET_TESTS=1 and Node's --env-file=.env.local.
// Admin privileges are confined to creating/deleting a temporary Auth fixture;
// every wallet read uses the ordinary authenticated client and real RLS.
describe(
  "F17 local Supabase integration",
  { skip: process.env.RUN_LOCAL_WALLET_TESTS !== "1" },
  () => {
    let admin: SupabaseClient<Database>;
    let member: SupabaseClient<Database>;
    let anonymous: SupabaseClient<Database>;
    let userId: string | undefined;
    before(async () => {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
      assert.ok(
        url && anonKey && serviceKey,
        "Local Supabase environment is required",
      );
      const target = new URL(url);
      assert.ok(
        target.protocol === "http:" &&
          ["127.0.0.1", "localhost"].includes(target.hostname) &&
          target.port === "54321",
        "Integration fixtures are restricted to the local development stack",
      );
      const options = {
        auth: { persistSession: false, autoRefreshToken: false },
      };
      admin = createClient<Database>(url, serviceKey, options);
      member = createClient<Database>(url, anonKey, options);
      anonymous = createClient<Database>(url, anonKey, options);
      const email = `wallet-pr1-${randomBytes(8).toString("hex")}@test.local`;
      const password = randomBytes(24).toString("base64url");
      const created = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      assert.equal(created.error, null);
      userId = created.data.user?.id;
      assert.ok(userId);
      const signedIn = await member.auth.signInWithPassword({
        email,
        password,
      });
      assert.equal(signedIn.error, null);
    });
    after(async () => {
      if (member) await member.auth.signOut();
      if (userId) {
        const deleted = await admin.auth.admin.deleteUser(userId);
        assert.equal(
          deleted.error,
          null,
          "Temporary local Auth fixture must be removed",
        );
      }
    });
    it("rejects an actual unauthenticated client", async () => {
      const result = await loadOwnWallet(anonymous, {});
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "unauthenticated");
    });
    it("denies direct wallet-route admission for a real account without Rewards capability", async () => {
      assert.equal(await getWalletAccess(member), "forbidden");
    });
    it("reads a genuine signed-in user's empty wallet through PostgREST and RLS", async () => {
      const verified = await member.auth.getUser();
      assert.equal(verified.data.user?.id, userId);
      const result = await loadOwnWallet(member, {});
      if (!result.ok) assert.fail(result.message);
      assert.equal(result.data.balance, null);
      assert.deepEqual(result.data.entries, []);
      assert.equal(result.data.pendingBonus, false);
    });
    it("handles XP/detail reads without creating a wallet or posting rewards", async () => {
      const result = await loadOwnWallet(member, {
        ledger: "xp",
        entry: "30000000-0000-4000-8000-000000000001",
      });
      if (!result.ok) assert.fail(result.message);
      assert.equal(result.data.detail, null);
      assert.equal(result.data.entryUnavailable, true);
      const wallets = await admin
        .from("wallets")
        .select("id")
        .eq("user_id", userId!);
      assert.equal(wallets.error, null);
      assert.deepEqual(wallets.data, []);
    });
  },
);
