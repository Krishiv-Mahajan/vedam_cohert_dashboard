import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createClient,
  AuthSessionMissingError,
  type User,
} from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { loadRewardCatalogue } from "../queries/load-reward-catalogue";
import { catalogueQuerySchema } from "../types/catalogue";
import {
  catalogueAvailability,
  catalogueHref,
  cataloguePage,
  cataloguePrice,
  catalogueStock,
} from "../utils/catalogue";
import {
  catalogueIds as ids,
  catalogueTime as time,
  sampleCatalogueDetail as detail,
  sampleCatalogueItem as item,
  sampleCatalogueVariant as variant,
  sampleCatalogueTerms as terms,
} from "./catalogue-fixtures";

function client(
  options: {
    signedIn?: boolean;
    staffOnly?: boolean;
    fail?: string;
    transform?: (table: string, url: URL, data: unknown) => unknown;
  } = {},
) {
  const requests: { url: URL; method: string }[] = [];
  const db = createClient<Database>(
    "http://127.0.0.1:54321",
    "test-public-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          requests.push({ url, method: init?.method ?? "GET" });
          const table = url.pathname.split("/").at(-1)!;
          if (options.fail === table)
            return new Response(
              JSON.stringify({
                code: "XX000",
                message: "private connection string and SQL",
              }),
              { status: 500, headers: { "Content-Type": "application/json" } },
            );
          const row = {
            ...item,
            provider_confirmed_by: null,
            provider_confirmed_at: null,
          };
          const variants = [
            variant,
            { ...variant, id: ids.soldOut, label: "Medium", available_qty: 0 },
          ];
          const defaults: Record<string, unknown> = {
            cohort_memberships: options.staffOnly
              ? []
              : [
                  {
                    id: ids.user,
                    cohort_id: ids.item,
                    status: "active",
                    academic_year: 1,
                  },
                ],
            role_grants: options.staffOnly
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
            wallet_balances: { vc_available: 100 },
            reward_items: url.searchParams.has("id")
              ? url.searchParams.get("id") === `eq.${ids.item}`
                ? row
                : null
              : [row],
            reward_variants: url.searchParams.has("id")
              ? (variants.find(
                  (v) =>
                    `eq.${v.id}` === url.searchParams.get("id") &&
                    `eq.${v.item_id}` === url.searchParams.get("item_id"),
                ) ?? null)
              : variants,
            reward_offer_terms: terms,
          };
          const data = options.transform
            ? options.transform(table, url, defaults[table])
            : defaults[table];
          return new Response(JSON.stringify(data ?? null), {
            headers: { "Content-Type": "application/json" },
          });
        },
      },
    },
  );
  const user: User = {
    id: ids.user,
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: time,
  };
  db.auth.getUser = async () =>
    options.signedIn === false
      ? { data: { user: null }, error: new AuthSessionMissingError() }
      : { data: { user }, error: null };
  return { db, requests };
}
function success(result: Awaited<ReturnType<typeof loadRewardCatalogue>>) {
  if (!result.ok) assert.fail(result.message);
  return result.data;
}

describe("F18 session, visibility and query boundaries", () => {
  it("requires an authenticated session before any reads", async () => {
    const { db, requests } = client({ signedIn: false });
    const result = await loadRewardCatalogue(db, {});
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "unauthenticated");
    assert.equal(requests.length, 0);
  });
  it("rejects dashboard-only staff before reading rewards or balances", async () => {
    const { db, requests } = client({ staffOnly: true });
    const result = await loadRewardCatalogue(db, {});
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "forbidden");
    assert.ok(
      requests.every(({ url }) =>
        ["cohort_memberships", "role_grants"].some((t) =>
          url.pathname.endsWith(t),
        ),
      ),
    );
  });
  it("rejects forged user IDs, unsupported kinds, duplicates and dangling variant IDs", async () => {
    for (const input of [
      { userId: ids.user },
      { kind: "experience" },
      { kind: ["benefit", "merchandise"] },
      { variant: ids.variant },
      { variantsBefore: `${time}~${ids.variant}` },
      { item: "bad" },
      { q: "x".repeat(101) },
    ]) {
      const { db, requests } = client();
      assert.equal((await loadRewardCatalogue(db, input)).ok, false);
      assert.equal(requests.length, 0);
    }
  });
  it("filters published items and variants explicitly and scopes the balance to the session", async () => {
    const { db, requests } = client();
    const data = success(
      await loadRewardCatalogue(db, { item: ids.item, variant: ids.variant }),
    );
    assert.equal(data.availableVc, 100);
    for (const { url, method } of requests) {
      assert.equal(method, "GET");
      if (
        ["reward_items", "reward_variants"].some((t) =>
          url.pathname.endsWith(t),
        )
      )
        assert.equal(url.searchParams.get("status"), "eq.published");
      if (url.pathname.endsWith("wallet_balances"))
        assert.equal(url.searchParams.get("user_id"), `eq.${ids.user}`);
    }
    assert.equal(data.detail?.selectedVariant?.id, ids.variant);
    assert.ok(
      !requests.some(
        ({ url }) =>
          url.pathname.includes("inventory_plans") ||
          url.pathname.includes("/rpc/"),
      ),
    );
  });
  it("uses only schema-backed categories and literal search names", async () => {
    const { db, requests } = client();
    success(
      await loadRewardCatalogue(db, { kind: "merchandise", q: "100%_off" }),
    );
    const request = requests.find(({ url }) =>
      url.pathname.endsWith("reward_items"),
    )!.url;
    assert.equal(request.searchParams.get("kind"), "eq.merchandise");
    assert.equal(request.searchParams.get("name"), "ilike.%100\\%\\_off%");
    assert.equal(request.searchParams.get("limit"), "25");
  });
  it("does not expose staff actor IDs in the member projection", async () => {
    const { db } = client();
    const data = success(await loadRewardCatalogue(db, {}));
    assert.ok(!("provider_confirmed_by" in data.items[0]));
    assert.ok(!("created_by" in data.items[0]));
  });
  it("does not open unpublished or missing items by URL", async () => {
    const { db } = client();
    const data = success(
      await loadRewardCatalogue(db, { item: ids.otherItem }),
    );
    assert.equal(data.itemUnavailable, true);
    assert.equal(data.detail, null);
  });
  it("keeps no-wallet zero distinct from failed or unsafe balance data", async () => {
    for (const value of [
      null,
      { vc_available: null },
      { vc_available: Number.MAX_SAFE_INTEGER + 1 },
    ]) {
      const { db } = client({
        transform: (table, _url, data) =>
          table === "wallet_balances" ? value : data,
      });
      const data = success(await loadRewardCatalogue(db, {}));
      assert.equal(data.availableVc, value === null ? 0 : null);
    }
    const { db } = client({ fail: "wallet_balances" });
    assert.equal(success(await loadRewardCatalogue(db, {})).availableVc, null);
  });
  it("returns a safe failure for catalogue and detail read errors", async () => {
    for (const table of [
      "reward_items",
      "reward_variants",
      "reward_offer_terms",
    ]) {
      const { db } = client({ fail: table });
      const result = await loadRewardCatalogue(db, { item: ids.item });
      assert.equal(result.ok, false);
      if (!result.ok)
        assert.equal(
          result.message,
          "Rewards could not be loaded. Please try again.",
        );
    }
  });
});

describe("F18 exact option selection, terms and availability", () => {
  it("never silently selects the first size", async () => {
    const { db } = client();
    const data = success(await loadRewardCatalogue(db, { item: ids.item }));
    assert.ok(data.detail);
    assert.equal(data.detail.selectedVariant, null);
    assert.equal(
      catalogueAvailability(data.detail, 100).label,
      "Choose a size or option",
    );
  });
  it("rejects a foreign or unavailable variant rather than falling back to another size", async () => {
    const { db, requests } = client();
    const data = success(
      await loadRewardCatalogue(db, {
        item: ids.item,
        variant: ids.foreignVariant,
      }),
    );
    assert.ok(data.detail);
    assert.equal(data.detail.variantUnavailable, true);
    assert.equal(data.detail.selectedVariant, null);
    assert.equal(
      catalogueAvailability(data.detail, 100).label,
      "Selected option unavailable",
    );
    const request = requests.find(
      ({ url }) => url.searchParams.get("id") === `eq.${ids.foreignVariant}`,
    )!.url;
    assert.equal(request.searchParams.get("item_id"), `eq.${ids.item}`);
  });
  it("shows sold out for the selected size even while another size is available", async () => {
    const { db } = client();
    const data = success(
      await loadRewardCatalogue(db, { item: ids.item, variant: ids.soldOut }),
    );
    assert.ok(data.detail);
    assert.equal(catalogueAvailability(data.detail, 100).label, "Sold out");
  });
  it("requires approved, readable, complete terms with no fabricated defaults", async () => {
    for (const value of [
      null,
      { ...terms, status: "draft" },
      { ...terms, hold_duration: {} },
      { ...terms, cancellation_terms: "" },
    ]) {
      const { db } = client({
        transform: (table, _url, data) =>
          table === "reward_offer_terms" ? value : data,
      });
      const data = success(
        await loadRewardCatalogue(db, { item: ids.item, variant: ids.variant }),
      );
      assert.ok(data.detail);
      assert.equal(data.detail.terms, null);
      assert.equal(catalogueAvailability(data.detail, 100).ready, false);
    }
  });
  it("does not treat an unknown, zero or malformed price as free", () => {
    for (const price of [null, 0, -1, 1.5]) {
      assert.equal(cataloguePrice(price), "Price unavailable");
      assert.equal(
        catalogueAvailability(
          { ...detail, selectedVariant: { ...variant, vc_price: price } },
          100,
        ).ready,
        false,
      );
    }
  });
  it("fails closed for unconfirmed benefits, unpublished options and mismatched item IDs", () => {
    for (const changed of [
      {
        ...detail,
        item: { ...item, kind: "benefit" as const, providerConfirmed: false },
      },
      { ...detail, selectedVariant: { ...variant, status: "draft" as const } },
      { ...detail, selectedVariant: { ...variant, item_id: ids.otherItem } },
    ])
      assert.equal(catalogueAvailability(changed, 100).ready, false);
  });
  it("separates stock availability, unknown balances and affordability", () => {
    assert.equal(
      catalogueAvailability(detail, null).label,
      "Balance unavailable",
    );
    assert.equal(
      catalogueAvailability(detail, 20).label,
      "Insufficient available VC",
    );
    assert.equal(catalogueAvailability(detail, 30).ready, true);
    assert.equal(
      catalogueAvailability(
        { ...detail, selectedVariant: { ...variant, available_qty: null } },
        100,
      ).label,
      "Availability unavailable",
    );
    assert.equal(catalogueStock(null), "Availability unavailable");
  });
});

describe("F18 catalogue and variant pagination", () => {
  it("validates cursor syntax and rejects filter injection", () => {
    for (const before of [
      "bad",
      `${time}~${ids.item},status.neq.draft`,
      `${time}~${ids.item}~extra`,
    ])
      assert.equal(catalogueQuerySchema.safeParse({ before }).success, false);
  });
  it("uses deterministic timestamp/ID ordering and retains microsecond cursor precision", async () => {
    const { db, requests } = client();
    success(
      await loadRewardCatalogue(db, {
        before: `${time}~${ids.item}`,
        item: ids.item,
        variantsBefore: `${time}~${ids.variant}`,
      }),
    );
    for (const table of ["reward_items", "reward_variants"]) {
      const request = requests.find(
        ({ url }) => url.pathname.endsWith(table) && url.searchParams.has("or"),
      )!.url;
      assert.equal(
        request.searchParams.get("order"),
        "created_at.desc,id.desc",
      );
      assert.ok(request.searchParams.get("or")!.includes(time));
    }
  });
  it("uses the last displayed row, not the sentinel, for the next cursor", () => {
    const rows = Array.from({ length: 26 }, (_, i) => ({
      ...variant,
      id: `30000000-0000-4000-8000-${String(100 - i).padStart(12, "0")}`,
    }));
    const page = cataloguePage(rows, 25);
    assert.equal(page.items.length, 25);
    assert.equal(page.nextCursor, `${time}~${rows[24].id}`);
    assert.equal(cataloguePage(rows.slice(0, 25), 25).nextCursor, null);
  });
  it("URL-encodes filters and keeps variant choice explicit", () => {
    const href = catalogueHref({
      q: "T-shirt & cap",
      item: ids.item,
      variant: ids.variant,
    });
    const url = new URL(href, "http://localhost");
    assert.equal(url.searchParams.get("q"), "T-shirt & cap");
    assert.equal(url.searchParams.get("variant"), ids.variant);
    assert.equal(catalogueHref(), "/rewards/catalogue");
  });
});

describe("F18 security audit regressions", () => {
  it("uses the parent gate for global/cohort Rewards staff and rejects unrelated scopes", async () => {
    for (const role of [
      "rewards_custodian",
      "finance_lead",
      "governance",
      "platform_admin",
    ]) {
      for (const scope_type of ["global", "cohort", "pod", "track"]) {
        const { db, requests } = client({
          staffOnly: true,
          transform: (table, _url, data) =>
            table === "role_grants"
              ? [
                  {
                    id: ids.user,
                    role,
                    scope_type,
                    scope_id: ids.item,
                    valid_until: null,
                  },
                ]
              : data,
        });
        const result = await loadRewardCatalogue(db, {});
        assert.equal(
          result.ok,
          scope_type === "global" || scope_type === "cohort",
        );
        if (!result.ok) {
          assert.equal(result.code, "forbidden");
          assert.ok(
            !requests.some(
              ({ url }) =>
                url.pathname.endsWith("wallet_balances") ||
                url.pathname.endsWith("reward_items"),
            ),
          );
        }
      }
    }
  });
  it("does not authorize expired Rewards staff or trust spoofed actor fields", async () => {
    const { db } = client({
      staffOnly: true,
      transform: (table, _url, data) =>
        table === "role_grants"
          ? [
              {
                id: ids.user,
                role: "finance_lead",
                scope_type: "global",
                scope_id: null,
                valid_until: "2000-01-01T00:00:00Z",
              },
            ]
          : data,
    });
    const result = await loadRewardCatalogue(db, {});
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "forbidden");
    for (const query of [
      { user_id: ids.user },
      { role: "governance" },
      { wallet_id: ids.item },
      { item: ids.item, variant: `${ids.variant},status.neq.draft` },
    ]) {
      const { db: other, requests } = client();
      assert.equal((await loadRewardCatalogue(other, query)).ok, false);
      assert.equal(requests.length, 0);
    }
  });
  it("keeps untrusted query/DB messages out of catalogue logs and member errors", async () => {
    const logs: unknown[][] = [];
    const saved = console.error;
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };
    try {
      const { db } = client({ fail: "reward_items" });
      const result = await loadRewardCatalogue(db, {
        q: "sensitive-search-marker",
      });
      assert.equal(result.ok, false);
      assert.doesNotMatch(
        JSON.stringify(result),
        /private connection|sensitive-search/,
      );
    } finally {
      console.error = saved;
    }
    assert.equal(logs.length, 1);
    assert.match(JSON.stringify(logs), /items/);
    for (const value of ["private connection", "sensitive-search", ids.user])
      assert.ok(!JSON.stringify(logs).includes(value));
  });
});

describe("F18 review diagnostic regressions", () => {
  for (const table of ["cohort_memberships", "role_grants"]) {
    it(`sanitizes shared authorization logs when ${table} fails`, async () => {
      const logs: unknown[][] = [];
      const saved = console.error;
      console.error = (...args: unknown[]) => {
        logs.push(args);
      };
      try {
        const { db, requests } = client({ fail: table });
        const result = await loadRewardCatalogue(db, {});
        assert.equal(result.ok, false);
        assert.doesNotMatch(JSON.stringify(result), /private connection|SQL/);
        assert.ok(
          !requests.some(({ url }) => url.pathname.endsWith("reward_items")),
        );
        const output = JSON.stringify(logs);
        assert.match(output, new RegExp(table));
        assert.match(output, /XX000/);
        for (const secret of [
          ids.user,
          "private connection",
          "SQL",
          "userId",
          "details",
          "hint",
        ])
          assert.ok(!output.includes(secret));
      } finally {
        console.error = saved;
      }
    });
  }
  it("records safe database codes and rejects arbitrary error-code payloads", async () => {
    const logs: unknown[][] = [];
    const saved = console.error;
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };
    try {
      await loadRewardCatalogue(client({ fail: "reward_variants" }).db, {
        item: ids.item,
      });
      assert.match(JSON.stringify(logs), /XX000/);
      const { db } = client();
      db.auth.getUser = async () => {
        throw Object.assign(new Error("secret-message"), {
          code: "secret-code",
        });
      };
      await loadRewardCatalogue(db, {});
      const output = JSON.stringify(logs);
      assert.match(output, /unexpected/);
      assert.match(output, /unknown/);
      assert.match(output, /trace/);
      assert.match(output, /load-reward-catalogue/);
      assert.doesNotMatch(
        output,
        /secret-message|secret-code|private connection/,
      );
    } finally {
      console.error = saved;
    }
  });
});

it("excludes suspended variants even when staff RLS allows broader inventory reads", async () => {
  const { db, requests } = client({
    staffOnly: true,
    transform: (table, _url, data) =>
      table === "role_grants"
        ? [
            {
              id: ids.user,
              role: "finance_lead",
              scope_type: "global",
              scope_id: null,
              valid_until: null,
            },
          ]
        : data,
  });
  assert.equal((await loadRewardCatalogue(db, { item: ids.item })).ok, true);
  const reads = requests.filter((r) =>
    r.url.pathname.endsWith("reward_variants"),
  );
  assert.ok(reads.length > 0);
  assert.ok(
    reads.every(
      (r) => r.url.searchParams.get("reconciliation_blocked") === "eq.false",
    ),
  );
});
