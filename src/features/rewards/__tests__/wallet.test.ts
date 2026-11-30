import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createClient,
  AuthSessionMissingError,
  type User,
} from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { loadOwnWallet } from "../queries/load-own-wallet";
import { walletHistorySchema, type WalletEntry } from "../types/wallet";
import { walletHistoryPage, walletHref } from "../utils/wallet-history";

const USER = "10000000-0000-4000-8000-000000000001";
const WALLET = "20000000-0000-4000-8000-000000000001";
const ENTRY = "30000000-0000-4000-8000-000000000001";
const AWARD = "40000000-0000-4000-8000-000000000001";
const RESERVATION = "50000000-0000-4000-8000-000000000001";
const user: User = {
  id: USER,
  aud: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-11-01T00:00:00Z",
};
const balance = {
  wallet_id: WALLET,
  xp_total: 200,
  vc_posted: 100,
  vc_held: 30,
  vc_available: 70,
};
const entry: WalletEntry = {
  id: ENTRY,
  amount: 100,
  kind: "contribution_award",
  created_at: "2026-11-30T10:00:00.123456+00:00",
  award_id: AWARD,
  correction_id: null,
  reverses_transaction_id: null,
  policy_version_id: null,
  reason: null,
  reservation_id: null,
};

type ResponseData = object | object[] | null;
function client(
  options: {
    signedIn?: boolean;
    respond?: (table: string, url: URL) => ResponseData;
    fail?: string;
    throw?: boolean;
  } = {},
) {
  const requests: URL[] = [];
  const db = createClient<Database>(
    "http://127.0.0.1:54321",
    "test-public-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input) => {
          const url = new URL(String(input));
          requests.push(url);
          const table = url.pathname.split("/").at(-1)!;
          if (options.throw)
            throw new Error("private database connection string");
          if (options.fail === table)
            return new Response(
              JSON.stringify({
                message: "private SQL and credential details",
                code: "XX000",
              }),
              { status: 500, headers: { "Content-Type": "application/json" } },
            );
          const defaults: Record<string, ResponseData> = {
            wallet_balances: balance,
            first_merge_bonuses: null,
            vc_holds: [],
            xp_transactions: [],
            vc_transactions: [],
          };
          const data = options.respond
            ? options.respond(table, url)
            : defaults[table];
          return new Response(JSON.stringify(data ?? null), {
            headers: { "Content-Type": "application/json" },
          });
        },
      },
    },
  );
  db.auth.getUser = async () =>
    options.signedIn === false
      ? { data: { user: null }, error: new AuthSessionMissingError() }
      : { data: { user }, error: null };
  return { db, requests };
}

function success(result: Awaited<ReturnType<typeof loadOwnWallet>>) {
  if (!result.ok) assert.fail(result.message);
  return result.data;
}

describe("F17 own-wallet query security and failures", () => {
  it("requires a validated identity before any data read", async () => {
    const { db, requests } = client({ signedIn: false });
    const result = await loadOwnWallet(db, {});
    assert.deepEqual(result, {
      ok: false,
      code: "unauthenticated",
      message: "Sign in to view your wallet.",
    });
    assert.equal(requests.length, 0);
  });
  it("rejects forged actor/wallet IDs, duplicate parameters and invalid ledgers", async () => {
    for (const input of [
      { userId: USER },
      { walletId: WALLET },
      { ledger: "cash" },
      { ledger: ["vc", "xp"] },
      { entry: "not-an-id" },
    ]) {
      const { db, requests } = client();
      const result = await loadOwnWallet(db, input);
      assert.equal(result.ok, false);
      assert.equal(requests.length, 0);
    }
  });
  it("scopes balance and pending bonus to the session user and all wallet reads to that wallet", async () => {
    const { db, requests } = client();
    const data = success(await loadOwnWallet(db, {}));
    assert.deepEqual(data.balance, {
      walletId: WALLET,
      xp: 200,
      posted: 100,
      held: 30,
      available: 70,
    });
    for (const r of requests) {
      if (
        ["wallet_balances", "first_merge_bonuses"].some((t) =>
          r.pathname.endsWith(t),
        )
      )
        assert.equal(r.searchParams.get("user_id"), `eq.${USER}`);
      else assert.equal(r.searchParams.get("wallet_id"), `eq.${WALLET}`);
    }
    const holds = requests.find((r) => r.pathname.endsWith("vc_holds"))!;
    assert.equal(holds.searchParams.get("status"), "eq.active");
    assert.equal(holds.searchParams.get("limit"), "11");
  });
  it("does not create a wallet or fabricate posted earnings when none exists", async () => {
    const { db, requests } = client({ respond: () => null });
    const data = success(await loadOwnWallet(db, {}));
    assert.equal(data.balance, null);
    assert.deepEqual(data.entries, []);
    assert.equal(requests.length, 2);
  });
  it("fails closed without exposing raw SQL or replacing failed balances with zero", async () => {
    for (const table of [
      "wallet_balances",
      "first_merge_bonuses",
      "vc_holds",
      "vc_transactions",
    ]) {
      const { db } = client({ fail: table });
      const result = await loadOwnWallet(db, {});
      assert.deepEqual(result, {
        ok: false,
        code: "unavailable",
        message: "Your wallet could not be loaded. Please try again.",
      });
    }
  });
  it("rejects missing or unsafe financial numbers instead of silently rounding", async () => {
    for (const xp of [null, Number.MAX_SAFE_INTEGER + 1, 0.5]) {
      const { db } = client({
        respond: (table) =>
          table === "wallet_balances" ? { ...balance, xp_total: xp } : null,
      });
      assert.equal((await loadOwnWallet(db, {})).ok, false);
    }
  });
  it("keeps a held bonus separate from posted balances", async () => {
    const { db } = client({
      respond: (table) =>
        table === "wallet_balances"
          ? balance
          : table === "first_merge_bonuses"
            ? { id: ENTRY }
            : [],
    });
    const data = success(await loadOwnWallet(db, {}));
    assert.equal(data.pendingBonus, true);
    assert.equal(data.balance?.available, 70);
    assert.equal(data.balance?.xp, 200);
  });
  it("does not reveal whether an inaccessible selected entry exists", async () => {
    const { db, requests } = client({
      respond: (table, url) =>
        table === "wallet_balances"
          ? balance
          : table === "vc_transactions" && !url.searchParams.has("id")
            ? []
            : null,
    });
    const data = success(await loadOwnWallet(db, { entry: ENTRY }));
    assert.equal(data.detail, null);
    assert.equal(data.entryUnavailable, true);
    const request = requests.find(
      (r) => r.searchParams.get("id") === `eq.${ENTRY}`,
    )!;
    assert.equal(request.searchParams.get("wallet_id"), `eq.${WALLET}`);
  });
  it("loads award provenance only after selecting an owned transaction", async () => {
    const { db } = client({
      respond: (table, url) =>
        table === "wallet_balances"
          ? balance
          : table === "vc_transactions"
            ? url.searchParams.has("id")
              ? entry
              : [entry]
            : table === "contribution_awards"
              ? { id: AWARD, tier: "B2", issued_at: entry.created_at }
              : null,
    });
    const data = success(await loadOwnWallet(db, { entry: ENTRY }));
    assert.equal(data.detail?.award?.tier, "B2");
  });
  it("scopes redemption details to both authenticated owner and wallet", async () => {
    const debit = {
      ...entry,
      kind: "redemption_debit",
      amount: -30,
      award_id: null,
      reservation_id: RESERVATION,
    };
    const { db, requests } = client({
      respond: (table, url) =>
        table === "wallet_balances"
          ? balance
          : table === "vc_transactions"
            ? url.searchParams.has("id")
              ? debit
              : [debit]
            : table === "reward_reservations"
              ? {
                  id: RESERVATION,
                  request_id: "test-request",
                  status: "fulfilled",
                  vc_price: 30,
                  created_at: entry.created_at,
                  fulfilled_at: entry.created_at,
                }
              : null,
    });
    const data = success(await loadOwnWallet(db, { entry: ENTRY }));
    assert.equal(data.detail?.reservation?.vc_price, 30);
    const request = requests.find((r) =>
      r.pathname.endsWith("reward_reservations"),
    )!;
    assert.equal(request.searchParams.get("wallet_id"), `eq.${WALLET}`);
    assert.equal(request.searchParams.get("user_id"), `eq.${USER}`);
  });
});

describe("F17 history pagination", () => {
  it("validates cursors before they reach a PostgREST filter", async () => {
    for (const before of [
      "garbage",
      `${entry.created_at}~${ENTRY},wallet_id.neq.null`,
      `${entry.created_at}~${ENTRY}~extra`,
    ]) {
      assert.equal(walletHistorySchema.safeParse({ before }).success, false);
      const { db, requests } = client();
      await loadOwnWallet(db, { before });
      assert.equal(requests.length, 0);
    }
  });
  it("uses timestamp and ID to paginate tied dates, retaining database microseconds", async () => {
    const { db, requests } = client();
    success(
      await loadOwnWallet(db, {
        before: `${entry.created_at}~${ENTRY}`,
        ledger: "xp",
      }),
    );
    const request = requests.find((r) =>
      r.pathname.endsWith("xp_transactions"),
    )!;
    assert.equal(request.searchParams.get("order"), "created_at.desc,id.desc");
    assert.equal(request.searchParams.get("limit"), "26");
    assert.equal(
      request.searchParams.get("or"),
      `(created_at.lt.${entry.created_at},and(created_at.eq.${entry.created_at},id.lt.${ENTRY}))`,
    );
  });
  it("uses the final displayed row rather than the extra row for the next cursor", () => {
    const rows = Array.from({ length: 26 }, (_, i) => ({
      ...entry,
      id: `30000000-0000-4000-8000-${String(100 - i).padStart(12, "0")}`,
    }));
    const page = walletHistoryPage(rows);
    assert.equal(page.entries.length, 25);
    assert.equal(page.nextCursor, `${rows[24].created_at}~${rows[24].id}`);
    assert.equal(walletHistoryPage(rows.slice(0, 25)).nextCursor, null);
  });
  it("limits displayed holds while retaining the full authoritative held balance", async () => {
    const holds = Array.from({ length: 11 }, (_, i) => ({
      id: String(i),
      amount: 1,
      created_at: entry.created_at,
      reservation_id: RESERVATION,
    }));
    const { db } = client({
      respond: (table) =>
        table === "wallet_balances"
          ? balance
          : table === "vc_holds"
            ? holds
            : null,
    });
    const data = success(await loadOwnWallet(db, {}));
    assert.equal(data.holds.length, 10);
    assert.equal(data.moreHolds, true);
    assert.equal(data.balance?.held, 30);
  });
  it("preserves ledger/cursor in detail URLs and resets them for other ledgers", () => {
    const before = `${entry.created_at}~${ENTRY}`;
    const url = new URL(
      walletHref({ ledger: "xp", before, entry: ENTRY }),
      "http://localhost",
    );
    assert.equal(url.searchParams.get("before"), before);
    assert.equal(url.searchParams.get("entry"), ENTRY);
    assert.equal(walletHref({ ledger: "vc" }), "/rewards/wallet?ledger=vc");
  });
});
