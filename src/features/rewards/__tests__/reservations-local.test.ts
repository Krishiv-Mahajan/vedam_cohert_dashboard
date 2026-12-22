import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { loadOwnReservations } from "../queries/load-own-reservations";
import { submitReservation } from "../queries/submit-reservation";
import { reviewedSnapshot } from "../utils/reservations";
import { sampleCatalogueDetail } from "./catalogue-fixtures";
const confirmation = {
  variantId: sampleCatalogueDetail.selectedVariant!.id,
  requestId: "19000000-0000-4000-8000-000000000001",
  expectedSnapshot: reviewedSnapshot(sampleCatalogueDetail),
  acceptedTerms: true,
};

describe(
  "F19 live local Auth boundary",
  { skip: process.env.RUN_LOCAL_RESERVATION_TESTS !== "1" },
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
      const email = `reservation-${randomBytes(8).toString("hex")}@test.local`;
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
      const result = await loadOwnReservations(anon, {});
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "unauthenticated");
    });
    it("does not treat a real authenticated account as a Rewards member without grants/membership", async () => {
      assert.equal((await caller.auth.getUser()).data.user?.id, userId);
      const result = await submitReservation(caller, confirmation);
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "forbidden");
    });
    it("rejects a genuine unadmitted session on direct request history", async () => {
      const result = await loadOwnReservations(caller, {});
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "forbidden");
    });
  },
);
