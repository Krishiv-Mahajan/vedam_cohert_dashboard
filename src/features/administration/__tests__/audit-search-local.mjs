// Opt-in regression against a dedicated local stack. No remote URL is accepted.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { resolve } from "node:path";

if (process.env.RUN_LOCAL_AUDIT_SEARCH_TESTS !== "1") {
  console.log(
    "SKIP: set RUN_LOCAL_AUDIT_SEARCH_TESTS=1 for isolated REST regressions.",
  );
  process.exit(0);
}
assert.ok(
  process.env.PROGRAMME_SUPABASE_WORKDIR,
  "Provide the dedicated Supabase workdir.",
);
const require = createRequire(resolve("package.json"));
const { createClient } = require("@supabase/supabase-js");
const { createJiti } = require("jiti");
const jiti = createJiti(import.meta.url);
const { buildAuditSearchFilter } = await jiti.import(
  "../utils/audit-search.ts",
);
const status = JSON.parse(
  execFileSync(
    "supabase",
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
assert.equal(
  status.API_URL,
  "http://127.0.0.1:59321",
  "Tests require the dedicated local stack.",
);
const options = { auth: { persistSession: false } };
const admin = createClient(status.API_URL, status.SERVICE_ROLE_KEY, options);
const password = randomBytes(24).toString("hex");
const tag = randomBytes(5).toString("hex");
const ids = [];
for (let i = 0; i < 3; i++) {
  const { data, error } = await admin.auth.admin.createUser({
    email: `audit-search-${tag}-${i}@example.test`,
    password,
    email_confirm: true,
  });
  assert.equal(error, null);
  ids.push(data.user.id);
}
const cases = [
  'Review, "pending" (scope)',
  "colon:review.draft",
  "%,id.gt.0",
  'quote " and (parentheses)',
];
const sqlValue = (value) => `'${value.replace(/'/g, "''")}'`;
const sql =
  `insert into public.role_grants(user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at) values('${ids[0]}','governance','global','Synthetic REST regression','${ids[1]}','active','${ids[2]}',now());` +
  cases
    .map(
      (reason) =>
        `select private.record_audit('audit.search.${tag}','profiles','${ids[0]}',null,${sqlValue(reason)});`,
    )
    .join("");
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
const caller = createClient(status.API_URL, status.ANON_KEY, options);
const { error } = await caller.auth.signInWithPassword({
  email: `audit-search-${tag}-0@example.test`,
  password,
});
assert.equal(error, null);
const legacy = await caller
  .from("audit_events")
  .select("id")
  .or(`reason.ilike.%${cases[0]}%`);
assert.equal(
  legacy.error?.code,
  "PGRST100",
  "The original filter syntax fails on legitimate punctuation.",
);
for (const search of cases) {
  const result = await caller
    .from("audit_events")
    .select("id,reason")
    .eq("action", `audit.search.${tag}`)
    .or(buildAuditSearchFilter(search));
  assert.equal(result.error, null, `Search succeeds for ${search}`);
  assert.equal(
    result.data.length,
    1,
    `Search cannot introduce extra logical predicates: ${search}`,
  );
  assert.equal(result.data[0].reason, search);
}
const student = createClient(status.API_URL, status.ANON_KEY, options);
const studentAuth = await student.auth.signInWithPassword({
  email: `audit-search-${tag}-2@example.test`,
  password,
});
assert.equal(studentAuth.error, null);
const restricted = await student
  .from("audit_events")
  .select("id")
  .or(buildAuditSearchFilter(cases[2]));
assert.equal(restricted.error, null);
assert.equal(
  restricted.data.length,
  0,
  "Ordinary users cannot read audit rows.",
);
console.log(
  "PASS: original punctuation failure reproduced; four REST search cases pass; logical-filter input and student RLS boundaries preserved.",
);
