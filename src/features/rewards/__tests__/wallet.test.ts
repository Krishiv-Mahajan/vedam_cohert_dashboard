import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createClient,
  AuthSessionMissingError,
  type User,
} from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getWalletAccess } from "../queries/get-wallet-access";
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
    memberships?: object[];
    roles?: object[];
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
            cohort_memberships: options.memberships ?? [],
            role_grants: options.roles ?? [],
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
  it("strips unknown query parameters such as cache-busters", async () => {
    const parsed = walletHistorySchema.safeParse({
      _cb: "1735200000",
      ledger: "vc",
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.deepEqual(parsed.data, {
        ledger: "vc",
        before: undefined,
        entry: undefined,
      });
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

describe("F17 Rewards capability gate", () => {
  it("requires authentication before querying membership or roles", async () => {
    const { db, requests } = client({ signedIn: false });
    assert.equal(await getWalletAccess(db), "unauthenticated");
    assert.equal(requests.length, 0);
  });
  it("denies dashboard-only staff with no Rewards capability", async () => {
    for (const role of ["mentor", "curriculum_lead", "scorer"]) {
      const { db, requests } = client({
        roles: [
          {
            id: ENTRY,
            role,
            scope_type: "global",
            scope_id: null,
            status: "active",
            valid_until: null,
          },
        ],
      });
      assert.equal(await getWalletAccess(db), "forbidden");
      assert.ok(requests.every((r) => !r.pathname.endsWith("wallet_balances")));
      const grants = requests.find((r) => r.pathname.endsWith("role_grants"))!;
      assert.equal(grants.searchParams.get("user_id"), `eq.${USER}`);
      assert.equal(grants.searchParams.get("status"), "eq.active");
    }
  });
  it("allows active, paused and graduated members", async () => {
    for (const status of ["active", "paused", "graduated"]) {
      const { db } = client({
        memberships: [
          { id: ENTRY, cohort_id: AWARD, status, academic_year: 1 },
        ],
      });
      assert.equal(await getWalletAccess(db), "allowed");
    }
  });
  it("allows reward staff only in the same scopes as the parent route", async () => {
    for (const role of [
      "rewards_custodian",
      "finance_lead",
      "governance",
      "platform_admin",
    ]) {
      for (const scope_type of ["global", "cohort"]) {
        const { db } = client({
          roles: [
            { id: ENTRY, role, scope_type, scope_id: null, valid_until: null },
          ],
        });
        assert.equal(await getWalletAccess(db), "allowed");
      }
    }
    for (const role of ["rewards_custodian", "finance_lead"]) {
      const { db } = client({
        roles: [
          {
            id: ENTRY,
            role,
            scope_type: "pod",
            scope_id: AWARD,
            valid_until: null,
          },
        ],
      });
      assert.equal(await getWalletAccess(db), "forbidden");
    }
  });
  it("rejects expired reward grants and accounts without membership/grants", async () => {
    const expired = client({
      roles: [
        {
          id: ENTRY,
          role: "finance_lead",
          scope_type: "global",
          valid_until: "2000-01-01T00:00:00Z",
        },
      ],
    });
    assert.equal(await getWalletAccess(expired.db), "forbidden");
    assert.equal(await getWalletAccess(client().db), "forbidden");
  });
});

describe("F17 correction and reversal source resolution", () => {
  const CORRECTION = "60000000-0000-4000-8000-000000000001";
  const ORIGINAL = "70000000-0000-4000-8000-000000000001";
  function sourceClient(
    selected: WalletEntry,
    original: WalletEntry | null = null,
    newTier: "B3" | null = "B3",
  ) {
    return client({
      respond: (table, url) => {
        if (table === "wallet_balances") return balance;
        if (table === "xp_transactions" || table === "vc_transactions") {
          if (url.searchParams.get("id") === `eq.${ORIGINAL}`) return original;
          return url.searchParams.has("id") ? selected : [selected];
        }
        if (table === "award_corrections")
          return {
            id: CORRECTION,
            award_id: AWARD,
            new_tier: newTier,
            reason: "Panel correction",
            appeal_decision_id: null,
            created_at: entry.created_at,
          };
        if (table === "contribution_awards")
          return { id: AWARD, tier: "B2", issued_at: entry.created_at };
        if (table === "reward_reservations")
          return {
            id: RESERVATION,
            request_id: "refund-request",
            status: "refunded",
            vc_price: 30,
            created_at: entry.created_at,
            fulfilled_at: entry.created_at,
          };
        return null;
      },
    });
  }
  it("resolves replacement and withdrawn outcomes without losing the original tier", async () => {
    for (const tier of ["B3", null] as const) {
      const { db, requests } = sourceClient(
        { ...entry, correction_id: CORRECTION, kind: "award_correction" },
        null,
        tier,
      );
      const data = success(await loadOwnWallet(db, { entry: ENTRY }));
      assert.equal(data.detail?.correction?.new_tier, tier);
      assert.equal(data.detail?.award?.tier, "B2");
      const correction = requests.find((r) =>
        r.pathname.endsWith("award_corrections"),
      )!;
      assert.equal(correction.searchParams.get("id"), `eq.${CORRECTION}`);
      assert.equal(correction.searchParams.get("award_id"), `eq.${AWARD}`);
    }
  });
  it("follows a VC refund to its same-wallet debit and reward reservation", async () => {
    const reversed = {
      ...entry,
      kind: "reversal" as const,
      award_id: null,
      reverses_transaction_id: ORIGINAL,
      amount: 30,
    };
    const debit = {
      ...entry,
      id: ORIGINAL,
      kind: "redemption_debit" as const,
      award_id: null,
      reservation_id: RESERVATION,
      amount: -30,
    };
    const { db, requests } = sourceClient(reversed, debit);
    const data = success(await loadOwnWallet(db, { entry: ENTRY }));
    assert.equal(data.detail?.original?.id, ORIGINAL);
    assert.equal(data.detail?.reservation?.status, "refunded");
    const lookup = requests.find(
      (r) => r.searchParams.get("id") === `eq.${ORIGINAL}`,
    )!;
    assert.ok(lookup.pathname.endsWith("vc_transactions"));
    assert.equal(lookup.searchParams.get("wallet_id"), `eq.${WALLET}`);
  });
  it("resolves XP reversal award context without switching ledgers", async () => {
    const { db, requests } = sourceClient(
      {
        ...entry,
        kind: "reversal",
        award_id: null,
        correction_id: CORRECTION,
        reverses_transaction_id: ORIGINAL,
      },
      { ...entry, id: ORIGINAL },
    );
    const data = success(
      await loadOwnWallet(db, { ledger: "xp", entry: ENTRY }),
    );
    assert.equal(data.detail?.award?.id, AWARD);
    assert.equal(data.detail?.correction?.new_tier, "B3");
    const lookup = requests.find(
      (r) => r.searchParams.get("id") === `eq.${ORIGINAL}`,
    )!;
    assert.ok(lookup.pathname.endsWith("xp_transactions"));
    assert.equal(lookup.searchParams.get("wallet_id"), `eq.${WALLET}`);
  });
  it("does not recover foreign original context through a broader lookup", async () => {
    const { db, requests } = sourceClient({
      ...entry,
      kind: "reversal",
      award_id: null,
      reverses_transaction_id: ORIGINAL,
    });
    const data = success(await loadOwnWallet(db, { entry: ENTRY }));
    assert.equal(data.detail?.original, null);
    assert.equal(data.detail?.reservation, null);
    assert.equal(data.detail?.award, null);
    assert.ok(
      !requests.some(
        (r) =>
          r.pathname.endsWith("reward_reservations") ||
          r.pathname.endsWith("contribution_awards"),
      ),
    );
  });
});

describe("F17 safe diagnostics", () => {
  it("logs operation and safe error code while withholding SQL, credentials and wallet IDs", async () => {
    const logs: unknown[][] = [];
    const saved = console.error;
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };
    try {
      for (const table of [
        "wallet_balances",
        "first_merge_bonuses",
        "vc_holds",
        "vc_transactions",
      ]) {
        const { db } = client({ fail: table });
        assert.equal((await loadOwnWallet(db, {})).ok, false);
      }
    } finally {
      console.error = saved;
    }
    assert.equal(logs.length, 4);
    assert.deepEqual(
      logs.map((l) => (l[1] as { operation: string }).operation),
      ["balance", "pending_bonus", "holds", "history"],
    );
    const text = JSON.stringify(logs);
    assert.ok(text.includes("XX000"));
    for (const forbidden of [
      "private SQL",
      "credential details",
      USER,
      WALLET,
      ENTRY,
    ])
      assert.ok(!text.includes(forbidden));
  });
  it("records caught exceptions without copying their sensitive message", async () => {
    const { db } = client();
    const logs: unknown[][] = [];
    const saved = console.error;
    db.from = () => {
      throw new Error("private database connection string");
    };
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };
    try {
      assert.equal((await loadOwnWallet(db, {})).ok, false);
    } finally {
      console.error = saved;
    }
    assert.equal(logs.length, 1);
    assert.match(JSON.stringify(logs), /unexpected/);
    assert.doesNotMatch(JSON.stringify(logs), /private database/);
  });
});
