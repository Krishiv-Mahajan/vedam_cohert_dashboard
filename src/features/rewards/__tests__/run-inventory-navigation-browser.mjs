// Run against a disposable local Supabase project named vedam_pr5_review.
// Build Next.js against that project's API first. The runner seeds synthetic
// users and records in that project for the browser, so reset or stop it after use.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../../..", import.meta.url));
const requireLocal = createRequire(join(repo, "package.json"));
const { createClient } = requireLocal("@supabase/supabase-js");
const { createServerClient } = requireLocal("@supabase/ssr");
const browserTools = process.env.INVENTORY_BROWSER_TOOLS;
const stack = process.env.PR5_NAV_SUPABASE_WORKDIR;
assert.ok(
  browserTools && stack,
  "Set INVENTORY_BROWSER_TOOLS and PR5_NAV_SUPABASE_WORKDIR",
);
const { chromium } = createRequire(join(resolve(browserTools), "package.json"))(
  "playwright",
);
const config = readFileSync(join(stack, "supabase", "config.toml"), "utf8");
assert.match(config, /^project_id = "vedam_pr5_review"$/m);
const status = JSON.parse(
  execFileSync("supabase", ["status", "--workdir", stack, "-o", "json"], {
    stdio: ["ignore", "pipe", "ignore"],
  }),
);
const dbUrl = new URL(status.API_URL);
assert.ok(
  dbUrl.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(dbUrl.hostname) &&
    dbUrl.port === "56321",
);
const port = "3015";
const base = `http://127.0.0.1:${port}`;
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const server = spawn(
  process.execPath,
  [
    join(repo, "node_modules/next/dist/bin/next"),
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    port,
  ],
  {
    cwd: repo,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
    },
    stdio: "ignore",
  },
);
let browser;
async function user() {
  const email = randomUUID() + "@test.local",
    password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.equal(error, null);
  return { id: data.user.id, email, password };
}
try {
  for (let i = 0; i < 40; i++) {
    try {
      await fetch(base + "/login");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  const [custodian, requester, reviewer] = await Promise.all([
    user(),
    user(),
    user(),
  ]);
  const fixture = `insert into public.profiles(id,full_name,display_name)
 values ('${custodian.id}','Fixture Custodian','Custodian'),('${requester.id}','Fixture Requester','Requester'),('${reviewer.id}','Fixture Reviewer','Reviewer') on conflict do nothing;
 insert into public.role_grants(user_id,role,scope_type,status,requested_by,decided_by,decided_at,reason)
 values ('${custodian.id}','rewards_custodian','global','active','${requester.id}','${reviewer.id}',now(),'Isolated browser test');`;
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      "supabase_db_vedam_pr5_review",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    { input: fixture, stdio: ["pipe", "ignore", "inherit"] },
  );
  const jar = new Map();
  const app = createServerClient(status.API_URL, status.ANON_KEY, {
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll: (cookies) =>
        cookies.forEach(({ name, value }) => {
          if (value) jar.set(name, value);
          else jar.delete(name);
        }),
    },
  });
  const logon = await app.auth.signInWithPassword({
    email: custodian.email,
    password: custodian.password,
  });
  assert.equal(logon.error, null);
  const variant = randomUUID();
  assert.equal(
    (
      await app.rpc("create_inventory_draft", {
        p_request_id: variant,
        p_sku: "SKU-Z-NAV-" + variant.slice(0, 8),
        p_label: "Small",
        p_name: "Navigation fixture",
        p_vc_price: 25,
      })
    ).error,
    null,
  );
  const contextParams = {
    variant,
    after: "SKU & 50",
    before: "9007199254740993",
    receipts: randomUUID(),
  };
  const workspace =
    base + "/rewards/inventory?" + new URLSearchParams(contextParams);
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies(
    Array.from(jar, ([name, value]) => ({ name, value, url: base })),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  for (const route of [
    "Record proposal",
    "Record delivery and QC",
    "Add draft variant",
    "Draft new merchandise",
  ]) {
    await page.goto(workspace);
    await page.getByRole("link", { name: route, exact: true }).click();
    await page.waitForURL((url) => url.searchParams.has("request"));
    const opened = new URL(page.url());
    const request = opened.searchParams.get("request");
    assert.match(request, /^[\da-f-]{36}$/);
    for (const [key, value] of Object.entries(contextParams))
      assert.equal(opened.searchParams.get(key), value, route);
    await page.reload();
    assert.equal(new URL(page.url()).searchParams.get("request"), request);
    const isDraft = route.includes("draft") || route.startsWith("Draft");
    if (isDraft) {
      if (route === "Draft new merchandise")
        await page.getByLabel("Item name").fill("Additional fixture item");
      await page.getByLabel("Unique SKU").fill("ZZ-" + request.slice(0, 8));
      await page.getByLabel("Variant / size").fill("Extra size");
      await page.getByRole("button", { name: "Save draft" }).click();
    } else if (route === "Record proposal") {
      await page.getByLabel("Proposed quantity").fill("7");
      await page.getByRole("button", { name: "Record proposal" }).click();
    } else {
      await page.getByLabel("Delivered quantity").fill("5");
      await page.getByLabel("Accepted quantity").fill("4");
      await page.getByLabel("Damaged quantity to quarantine").fill("1");
      await page
        .getByLabel("Quality inspection and unaccepted-unit notes")
        .fill("Isolated fixture");
      await page
        .getByRole("button", { name: "Record delivery", exact: true })
        .click();
    }
    await page
      .getByRole("link", { name: "Return to inventory history" })
      .click();
    await page.waitForURL((url) => url.pathname === "/rewards/inventory");
    const returned = new URL(page.url());
    assert.equal(returned.searchParams.get("after"), contextParams.after);
    assert.equal(
      returned.searchParams.get("variant"),
      isDraft ? request : variant,
    );
    assert.equal(
      returned.searchParams.get("before"),
      isDraft ? null : contextParams.before,
    );
    assert.equal(
      returned.searchParams.get("receipts"),
      isDraft ? null : contextParams.receipts,
    );
    assert.equal(returned.searchParams.has("request"), false);
    console.log("PASS: workspace, form, refresh, save and return for " + route);
  }
  const env = { ...process.env, PR4_APP_URL: base };
  execFileSync(
    process.execPath,
    [join(repo, "src/features/rewards/__tests__/run-fulfillment-proxy.mjs")],
    { cwd: repo, env, stdio: "inherit" },
  );
} finally {
  if (browser) await browser.close();
  server.kill();
}
