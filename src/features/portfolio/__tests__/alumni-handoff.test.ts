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

  // 3. Approved policy with empty config does NOT fabricate 90 days, benefits, or retention text
  mockTables.policies = [
    {
      id: "p1",
      key: "graduate_terms",
      policy_versions: [
        {
          id: "v-empty",
          version_number: 3,
          status: "approved",
          config: {},
          public_summary: null,
          effective_from: past,
          effective_to: null,
        },
      ],
    },
  ];
  const emptyTermsStatus = await getAlumniStatus("grad-1");
  assert.equal(emptyTermsStatus.publishedTerms?.redemptionWindowDays, null);
  assert.deepEqual(emptyTermsStatus.publishedTerms?.benefits, []);
  assert.equal(emptyTermsStatus.publishedTerms?.vcRetention, null);
  const emptyHtml = renderToStaticMarkup(
    createElement(AlumniDashboard, {
      initialData: emptyTermsStatus,
      userEmail: "grad@example.test",
    }),
  );
  const stripTags = (markup: string) =>
    markup
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const emptyText = stripTags(emptyHtml);
  assert.ok(emptyText.includes("Not published"));
  assert.ok(!/\b90\b/.test(emptyText));
  assert.ok(!/community_access|community access/i.test(emptyText));
  assert.ok(!/library_archive|library archive/i.test(emptyText));
  console.log(
    "PASS: approved graduate_terms with empty config does not fabricate defaults",
  );

  // 4. Superseded-only policy is NOT returned as publishedTerms
  mockTables.policies = [
    {
      id: "p1",
      key: "graduate_terms",
      policy_versions: [
        {
          id: "v-superseded-only",
          version_number: 2,
          status: "superseded",
          config: { redemption_window_days: 120, benefits: ["legacy_perk"] },
          public_summary: "Superseded only",
          effective_from: past,
          effective_to: null,
        },
      ],
    },
  ];
  const supersededStatus = await getAlumniStatus("grad-1");
  assert.equal(supersededStatus.publishedTerms, null);
  console.log("PASS: superseded-only policy is not exposed as publishedTerms");

  // 5. AlumniDashboard renders Terms pending when no approved version exists,
  // and every cross-module link resolves to a real page.tsx on disk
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
  const htmlText = stripTags(html);
  assert.ok(htmlText.includes("Terms pending"));
  assert.ok(!/\b90\b/.test(htmlText));
  assert.ok(!/community_access|community access/i.test(htmlText));
  assert.ok(!/library_archive|library archive/i.test(htmlText));
  assert.ok(
    htmlText.includes("Unconfirmed sponsored benefits remain disabled"),
  );

  const linkedRoutes: Array<[string, string]> = [
    ["/app/portfolio", "src/app/(dashboard)/app/portfolio/page.tsx"],
    ["/app/assessments", "src/app/(dashboard)/app/assessments/page.tsx"],
    ["/rewards/wallet", "src/app/(dashboard)/rewards/wallet/page.tsx"],
    [
      "/rewards/reservations",
      "src/app/(dashboard)/rewards/reservations/page.tsx",
    ],
    ["/rewards/catalogue", "src/app/(dashboard)/rewards/catalogue/page.tsx"],
    ["/settings/profile", "src/app/(dashboard)/settings/profile/page.tsx"],
    ["/showcase", "src/app/(public)/showcase/page.tsx"],
  ];
  for (const [href, file] of linkedRoutes) {
    assert.ok(html.includes(`href="${href}"`), `missing link to ${href}`);
    assert.ok(
      fs.existsSync(path.join(repoRoot, file)),
      `missing route file ${file} for ${href}`,
    );
  }
  console.log(
    "PASS: missing approved version shows Terms pending and all 7 linked routes exist on disk",
  );

  assert.ok(fs.existsSync(path.join(repoRoot, "src/app/(dashboard)/alumni")));
  console.log("\n5 passed, 0 failed");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
