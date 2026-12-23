import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import type { AlumniStatusResponse } from "../types/alumni";

const repoRoot = path.resolve(__dirname, "../../../..");

const tsExtensions = require.extensions as Record<
  string,
  (mod: NodeJS.Module, filename: string) => void
>;
const compile = (mod: NodeJS.Module, filename: string) => {
  const source = fs.readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  (
    mod as NodeJS.Module & { _compile: (c: string, f: string) => void }
  )._compile(outputText, filename);
};
tsExtensions[".ts"] = compile;
tsExtensions[".tsx"] = compile;

let mockTables: Record<string, unknown[]> = {};
const originalLoad = (
  Module as unknown as {
    _load: (req: string, parent: NodeModule, isMain: boolean) => unknown;
  }
)._load;

(
  Module as unknown as {
    _load: (req: string, parent: NodeModule, isMain: boolean) => unknown;
  }
)._load = function (request: string, parent: NodeModule, isMain: boolean) {
  if (request === "@/lib/supabase/server") {
    const query = (table: string) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const chain = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          filters.push((row) => row[col] === val);
          return chain;
        },
        lte: (col: string, val: string) => {
          filters.push((row) => String(row[col] ?? "") <= val);
          return chain;
        },
        order: () => chain,
        limit: () => chain,
        maybeSingle: async () => {
          const rows = (mockTables[table] ?? []) as Record<string, unknown>[];
          return { data: rows.find((r) => filters.every((f) => f(r))) ?? null };
        },
        then: (resolve: (v: unknown) => void) => {
          const rows = (mockTables[table] ?? []) as Record<string, unknown>[];
          resolve({ data: rows.filter((r) => filters.every((f) => f(r))) });
        },
      };
      return chain;
    };
    return {
      createClient: async () => ({
        auth: {
          getUser: async () => ({ data: { user: { id: "grad-1" } } }),
        },
        from: query,
      }),
    };
  }
  if (request === "next/link") {
    return {
      __esModule: true,
      default: ({
        href,
        children,
        ...props
      }: {
        href: string;
        children: unknown;
      }) => createElement("a", { href, ...props }, children as never),
    };
  }
  if (request === "../actions/update-directory-opt-in") {
    return { updateDirectoryOptIn: async () => ({ success: true }) };
  }
  return originalLoad.call(this, request, parent, isMain);
};

async function run() {
  const { getAlumniStatus } = await import("../queries/get-alumni-status");
  const { AlumniDashboard } = await import("../components/alumni-dashboard");

  const past = new Date(Date.now() - 86400_000).toISOString();
  const future = new Date(Date.now() + 86400_000).toISOString();

  // 1. Expired mentor grant does NOT confer active mentor role; effective approved policy wins over superseded
  mockTables = {
    cohort_memberships: [
      {
        id: "m1",
        user_id: "grad-1",
        cohort_id: "c1",
        academic_year: 1,
        status: "graduated",
        joined_at: past,
        graduated_at: past,
        cohorts: { id: "c1", code: "C1", name: "Cohort 1" },
      },
    ],
    graduation_records: [],
    alumni_memberships: [],
    policies: [
      {
        id: "p1",
        key: "graduate_terms",
        policy_versions: [
          {
            id: "v-approved",
            version_number: 1,
            status: "approved",
            config: {
              redemption_window_days: 60,
              benefits: ["alumni_directory"],
            },
            public_summary: "Approved v1",
            effective_from: past,
            effective_to: null,
          },
          {
            id: "v-superseded",
            version_number: 2,
            status: "superseded",
            config: {
              redemption_window_days: 120,
              benefits: ["legacy_perk"],
            },
            public_summary: "Superseded v2",
            effective_from: past,
            effective_to: null,
          },
        ],
      },
    ],
    policy_decisions: [{ code: "D12", status: "resolved" }],
    wallets: [{ id: "w1", user_id: "grad-1" }],
    xp_transactions: [{ wallet_id: "w1", amount: 500 }],
    vc_transactions: [{ wallet_id: "w1", amount: 120 }],
    vc_holds: [{ wallet_id: "w1", status: "active", amount: 20 }],
    role_grants: [
      {
        id: "g-expired",
        user_id: "grad-1",
        role: "mentor",
        status: "active",
        valid_from: "2025-01-01T00:00:00.000Z",
        valid_until: past,
      },
      {
        id: "g-future",
        user_id: "grad-1",
        role: "mentor",
        status: "active",
        valid_from: future,
        valid_until: null,
      },
    ],
  };

  const status = await getAlumniStatus("grad-1");
  assert.equal(status.hasMentorRole, false);
  assert.equal(status.publishedTerms?.versionId, "v-approved");
  assert.equal(status.publishedTerms?.redemptionWindowDays, 60);
  assert.equal(status.balances.lifetimeXp, 500);
  assert.equal(status.balances.postedVc, 120);
  assert.equal(status.balances.activeHoldsVc, 20);
  assert.equal(status.balances.availableVc, 100);
  console.log(
    "PASS: expired/future mentor grants ignored and approved policy preferred over superseded",
  );

  // 2. Currently valid mentor grant sets hasMentorRole = true
  mockTables.role_grants = [
    {
      id: "g-valid",
      user_id: "grad-1",
      role: "mentor",
      status: "active",
      valid_from: past,
      valid_until: future,
    },
  ];
  const mentorStatus = await getAlumniStatus("grad-1");
  assert.equal(mentorStatus.hasMentorRole, true);
  console.log("PASS: valid active mentor grant sets hasMentorRole = true");

  // 3. AlumniDashboard does NOT fabricate 90-day defaults when D12/graduate_terms is absent,
  // and exposes cross-module handoff links
  const unresolvedData: AlumniStatusResponse = {
    ...status,
    publishedTerms: null,
  };
  const html = renderToStaticMarkup(
    createElement(AlumniDashboard, {
      initialData: unresolvedData,
      userEmail: "grad@example.test",
    }),
  );
  assert.ok(html.includes("Pending D12"));
  assert.ok(!html.includes("90</span><span"));
  assert.ok(html.includes("Unconfirmed sponsored benefits remain disabled"));
  for (const href of [
    "/app/portfolio",
    "/app/assessments",
    "/rewards/wallet",
    "/rewards/reservations",
    "/rewards/catalogue",
    "/settings/profile",
    "/showcase",
  ]) {
    assert.ok(html.includes(`href="${href}"`), `missing link to ${href}`);
  }
  console.log(
    "PASS: unresolved D12 shows Pending D12 and all cross-module handoff links render",
  );

  assert.ok(fs.existsSync(path.join(repoRoot, "src/app/(dashboard)/alumni")));
  console.log("\n3 passed, 0 failed");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
