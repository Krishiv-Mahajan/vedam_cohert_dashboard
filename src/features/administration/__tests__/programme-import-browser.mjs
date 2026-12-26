import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
if (process.env.RUN_LOCAL_PROGRAMME_IMPORT_BROWSER_TESTS !== "1") {
  console.log(
    "SKIP: set RUN_LOCAL_PROGRAMME_IMPORT_BROWSER_TESTS=1 for isolated local browser tests.",
  );
  process.exit(0);
}
const repo = process.cwd();
assert.ok(
  process.env.PROGRAMME_BROWSER_TOOLS,
  "Set PROGRAMME_BROWSER_TOOLS to external Playwright tooling.",
);
assert.ok(
  process.env.PROGRAMME_SUPABASE_WORKDIR,
  "Set PROGRAMME_SUPABASE_WORKDIR to the isolated Supabase workdir.",
);
const require = createRequire(repo + "/package.json");
const { createClient } = require("@supabase/supabase-js");
const { createServerClient } = require("@supabase/ssr");
const { chromium } = createRequire(
  resolve(process.env.PROGRAMME_BROWSER_TOOLS, "package.json"),
)("playwright");
const status = JSON.parse(
  execFileSync(
    "/opt/homebrew/bin/supabase",
    [
      "status",
      "--workdir",
      process.env.PROGRAMME_SUPABASE_WORKDIR,
      "-o",
      "json",
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ),
);
assert.equal(status.API_URL, "http://127.0.0.1:59321");
const password = randomBytes(24).toString("hex");
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const ids = [];
const tag = randomBytes(5).toString("hex");
for (let i = 0; i < 3; i++) {
  const { data, error } = await admin.auth.admin.createUser({
    email: `browser-${tag}-${i}@example.test`,
    password,
    email_confirm: true,
  });
  assert.equal(error, null);
  ids.push(data.user.id);
}
const cohortCode = `BROWSER${tag.toUpperCase()}`;
const intake = 1000000 + Number.parseInt(tag.slice(0, 6), 16);
const sql = `insert into public.role_grants(user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at) values ('${ids[0]}','governance','global','Synthetic browser validation','${ids[1]}','active','${ids[2]}',now()),('${ids[0]}','platform_admin','global','Synthetic browser validation','${ids[1]}','active','${ids[2]}',now()); insert into public.cohorts(code,name,intake_number,eligible_academic_years) values('${cohortCode}','Browser synthetic cohort',${intake},array[1]::smallint[]);`;
execFileSync(
  "docker",
  [
    "exec",
    "supabase_db_vedam_krishiv_goal",
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    sql,
  ],
  { stdio: "pipe" },
);
let cookies = [];
const client = createServerClient(status.API_URL, status.ANON_KEY, {
  cookies: {
    getAll: () => [],
    setAll: (values) => {
      cookies = values;
    },
  },
});
const { error } = await client.auth.signInWithPassword({
  email: `browser-${tag}-0@example.test`,
  password,
});
assert.equal(error, null);
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", "6041"],
  {
    cwd: repo,
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: status.ANON_KEY,
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let output = "";
server.stdout.on("data", (d) => (output += d));
server.stderr.on("data", (d) => (output += d));
let browser;
try {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch("http://localhost:6041/login");
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  browser = await chromium.launch();
  const context = await browser.newContext();
  await context.addCookies(
    cookies.map(({ name, value, options }) => ({
      name,
      value,
      domain: "localhost",
      path: options.path || "/",
      httpOnly: options.httpOnly || false,
      sameSite: "Lax",
    })),
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:6041/settings/imports");
  await page.getByRole("button", { name: "New Import (A06)" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  const choices = await dialog
    .getByLabel("Import Type")
    .locator("option")
    .evaluateAll((options) => options.map((x) => x.value));
  assert.deepEqual(choices, [
    "admissions_roster",
    "cohort_days",
    "phases",
    "sessions",
    "inventory_plan",
  ]);
  await dialog
    .getByLabel("Target Cohort")
    .selectOption({ label: `${cohortCode} — Browser synthetic cohort` });
  await dialog.getByLabel("Source Reference").fill(`Browser regression ${tag}`);
  await dialog
    .getByLabel("Content (CSV)")
    .fill('day_number,title\n1,"unclosed');
  await dialog.getByRole("button", { name: /preview/i }).click();
  await dialog
    .getByRole("alert")
    .filter({ hasText: "Unclosed quoted CSV field" })
    .waitFor();
  await dialog
    .getByLabel("Content (CSV)")
    .fill(
      'day_number,title,notes\n1,"Orientation, welcome","line one\nline two"',
    );
  await dialog.getByRole("button", { name: /preview/i }).click();
  assert.ok((await dialog.innerText()).includes("1 valid rows"));
  await dialog.getByRole("button", { name: "Stage & Validate Draft" }).click();
  await page.waitForURL(/settings\/imports\//);
  const jobs = await client
    .from("import_jobs")
    .select("id,status")
    .eq("source_reference", `Browser regression ${tag}`);
  assert.equal(jobs.error, null);
  assert.equal(jobs.data.length, 1);
  assert.equal(jobs.data[0].status, "validated");
  const rows = await client
    .from("import_job_rows")
    .select("payload")
    .eq("job_id", jobs.data[0].id);
  assert.equal(rows.error, null);
  assert.equal(rows.data[0].payload.notes, "line one\nline two");
  await page.goto("http://localhost:6041/settings/imports");
  await page.getByRole("button", { name: "New Import (A06)" }).click();
  await dialog.getByLabel("Import Type").selectOption("admissions_roster");
  await dialog
    .getByLabel("Target Cohort")
    .selectOption({ label: `${cohortCode} — Browser synthetic cohort` });
  await dialog.locator('input[type="file"]').setInputFiles({
    name: `roster-${tag}.csv`,
    mimeType: "text/csv",
    buffer: Buffer.from("email,academic_year\nTEST@example.test,1"),
  });
  await page.waitForFunction(() =>
    document.querySelector("textarea")?.value.includes("TEST@example.test"),
  );
  await dialog.getByRole("button", { name: /preview/i }).click();
  assert.ok((await dialog.innerText()).includes("1 valid rows"));
  await dialog.getByRole("button", { name: "Stage & Validate Draft" }).click();
  await page.waitForURL(/settings\/imports\//);
  const rosterJobs = await client
    .from("import_jobs")
    .select("id,status")
    .eq("source_reference", `roster-${tag}.csv`);
  assert.equal(rosterJobs.error, null);
  assert.equal(rosterJobs.data.length, 1);
  assert.equal(rosterJobs.data[0].status, "validated");
  const rosterRows = await client
    .from("import_job_rows")
    .select("payload")
    .eq("job_id", rosterJobs.data[0].id);
  assert.equal(rosterRows.error, null);
  assert.deepEqual(rosterRows.data[0].payload, {
    email: "test@example.test",
    academic_year: 1,
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: authenticated Chromium import preview and atomic server action staging; no browser errors.",
  );
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  writeFileSync("/tmp/vedam-import-browser-server.log", output);
}
