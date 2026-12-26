import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { AUTHORIZED_DECISION_RESOLUTIONS } from "../types/policies";

/**
 * The policy screen may only offer a decision the database will accept.
 *
 * Both sides carry the same list: the case arms of public.approve_policy_version
 * in the migrations, and AUTHORIZED_DECISION_RESOLUTIONS in the UI. If they
 * drift, a decision becomes unapprovable through the product while the database
 * would have allowed it, or the screen offers an approval the database refuses.
 * This test reads the migrations and compares.
 */
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const migrationsDir = path.join(repoRoot, "supabase", "migrations");

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`PASS: ${message}`);
  } else {
    failed++;
    console.error(`FAIL: ${message}`);
  }
}

function authorisedPairsFromMigrations(): Map<string, string[]> {
  const pairs = new Map<string, string[]>();

  for (const file of fs.readdirSync(migrationsDir).sort()) {
    if (!file.endsWith(".sql")) {
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");

    if (!sql.includes("approve_policy_version")) {
      continue;
    }

    const armPattern =
      /when '([A-Z][0-9]{2})' then[\s\S]{0,400}?v_policy\.key <> '([a-z_]+)'/g;

    for (const match of sql.matchAll(armPattern)) {
      const code = match[1] ?? "";
      const key = match[2] ?? "";

      if (!code || !key) {
        continue;
      }

      const existing = pairs.get(key) ?? [];

      if (!existing.includes(code)) {
        pairs.set(key, [...existing, code].sort());
      }
    }
  }

  return pairs;
}

function main() {
  const fromMigrations = authorisedPairsFromMigrations();

  assert(
    fromMigrations.size >= 7,
    `the migrations authorise seven policy keys (found ${fromMigrations.size})`,
  );

  for (const [key, codes] of fromMigrations) {
    const offered = [...(AUTHORIZED_DECISION_RESOLUTIONS[key] ?? [])].sort();

    assert(
      offered.join(",") === codes.join(","),
      `the policy screen offers exactly ${codes.join(", ")} for ${key} (offers: ${offered.join(", ") || "nothing"})`,
    );
  }

  const migrationKeys = new Set(fromMigrations.keys());
  const extraKeys = Object.keys(AUTHORIZED_DECISION_RESOLUTIONS).filter(
    (key) => !migrationKeys.has(key),
  );

  assert(
    extraKeys.length === 0,
    `the policy screen offers no decision the migrations do not authorise (extra: ${extraKeys.join(", ") || "none"})`,
  );

  console.log(
    `\n=== POLICY ASSOCIATION PARITY: ${passed} passed, ${failed} failed ===`,
  );

  if (failed > 0) {
    process.exit(1);
  }
}

main();
