// Who may open the staff repository governance page (/work/repositories).
//
// A member without an active technical_lead, verification_lead or track_lead
// grant must be sent to /access-denied like every other staff route, and must
// not cause a governance read. The page used to render an in-page denial, which
// is what F11 issue #123 reports.
//
// Run with `npx tsx --conditions=react-server <file>`: the module under test is
// server-only.

import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";
import {
  ACCESS_DENIED_PATH,
  resolveStaffGovernanceAccess,
} from "../queries/resolve-governance-access";
import { getRepositoriesGovernanceWithClient } from "../queries/get-repositories-governance";
import {
  deriveW05Permissions,
  type ActiveRoleGrantRef,
  type RepositoryGovernanceData,
} from "../types/issues";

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

/** A client that fails loudly if the page reads anything for a refused member. */
function forbiddenClient(): SupabaseClient<Database> {
  const refuse = () => {
    throw new Error("a refused member must not cause a governance read");
  };

  return {
    from: refuse,
    rpc: refuse,
  } as unknown as SupabaseClient<Database>;
}

const studentRoles: ActiveRoleGrantRef[] = [];

const verificationLead: ActiveRoleGrantRef[] = [
  { role: "verification_lead", scope_type: "global", scope_id: null },
];

const scopedTrackLead: ActiveRoleGrantRef[] = [
  { role: "track_lead", scope_type: "track", scope_id: "track-1" },
];

function governance(
  activeRoles: ActiveRoleGrantRef[],
): RepositoryGovernanceData {
  return {
    repositories: [],
    issues: [],
    tracks: [],
    permissions: deriveW05Permissions(activeRoles),
    repositoriesTruncated: false,
    issuesTruncated: false,
  };
}

async function testRefusedMemberIsRedirected() {
  const access = await resolveStaffGovernanceAccess({
    supabase: forbiddenClient(),
    activeRoles: studentRoles,
  });

  assert(
    access.kind === "redirect",
    "a member with no staff grant is redirected rather than shown the page",
  );
  assert(
    access.kind === "redirect" && access.to === "/access-denied",
    "the redirect goes to the shared access-denied page",
  );
}

async function testStaffMemberRenders() {
  for (const [label, roles] of [
    ["verification lead", verificationLead],
    ["scoped track lead", scopedTrackLead],
  ] as const) {
    const access = await resolveStaffGovernanceAccess({
      supabase: forbiddenClient(),
      activeRoles: roles,
      loadGovernance: async (_client, activeRoles) => governance(activeRoles),
    });

    assert(
      access.kind === "render" && access.data.permissions.canAccessW05,
      `a ${label} reaches the governance workspace`,
    );
  }
}

async function testRefusedMemberDoesNotRead() {
  // The real query, not a stub: for a refused member it must return before it
  // touches the database, which the throwing client would expose.
  const data = await getRepositoriesGovernanceWithClient(
    forbiddenClient(),
    studentRoles,
  );

  assert(
    data.permissions.canAccessW05 === false,
    "the governance query itself refuses a member with no staff grant",
  );
  assert(
    data.repositories.length === 0 && data.issues.length === 0,
    "a refused member is given no repository or issue data",
  );
}

function testAccessDeniedRouteExists() {
  const route = path.join(
    process.cwd(),
    "src/app/(auth)/access-denied/page.tsx",
  );

  assert(
    fs.existsSync(route),
    "the redirect target is a real route in the app",
  );
  assert(
    ACCESS_DENIED_PATH === "/access-denied",
    "the redirect path matches the route the app serves",
  );
}

async function main() {
  await testRefusedMemberIsRedirected();
  await testStaffMemberRenders();
  await testRefusedMemberDoesNotRead();
  testAccessDeniedRouteExists();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
