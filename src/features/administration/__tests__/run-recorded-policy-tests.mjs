// Run this data-migration regression separately because Supabase's test container
// copies SQL test inputs, not migration files referenced by psql \ir directives.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

if (process.env.RUN_LOCAL_POLICY_DRAFT_TESTS !== "1") {
  console.log(
    "SKIP: set RUN_LOCAL_POLICY_DRAFT_TESTS=1 for isolated recording tests.",
  );
  process.exit(0);
}
const workdir = process.env.PROGRAMME_SUPABASE_WORKDIR;
assert.ok(workdir, "Provide the dedicated Supabase workdir.");
const status = JSON.parse(
  execFileSync("supabase", ["status", "--workdir", workdir, "-o", "json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }),
);
assert.equal(
  status.API_URL,
  "http://127.0.0.1:59321",
  "Tests require the isolated local stack.",
);
const root = fileURLToPath(new URL("../../../../", import.meta.url));
const migrationName = "20261214190000_record_programme_decisions.sql";
const migration = readFileSync(
  join(root, "supabase/migrations", migrationName),
  "utf8",
);
const template = readFileSync(
  join(root, "supabase/tests/policy/recorded_policy_drafts.psql"),
  "utf8",
);
const directive = `\\ir ../../migrations/${migrationName}`;
assert.equal(
  template.split(directive).length - 1,
  3,
  "Every scenario executes the actual migration source.",
);
const expanded = template.split(directive).join(migration);
const directory = mkdtempSync(join(tmpdir(), "vedam-policy-recording-"));
try {
  const path = join(directory, "recorded-policy-drafts.test.sql");
  writeFileSync(path, expanded);
  const result = spawnSync(
    "supabase",
    ["--workdir", workdir, "test", "db", path],
    { stdio: "inherit" },
  );
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
