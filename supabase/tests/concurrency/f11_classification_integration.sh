#!/usr/bin/env bash
set -euo pipefail

# F11 Live PostgREST + RLS Classification Integration Harness
#
# Seeds >1,200 classification rows across multiple repositories in local
# Supabase, signs up a real local authenticated user via GoTrue (anon key),
# compiles and executes the real production TypeScript query functions
# (`getCuratedIssuesWithClient`, `getRepositoriesGovernanceWithClient`,
# `getRepositoryClassificationStates`, `getRepositoryClassificationHistory`)
# against local PostgREST (`max_rows = 1000`) and PostgreSQL 17 RLS.
#
# Usage: Run against a freshly reset local Supabase database (`npm run db:reset`).
# Leaves committed fixture rows in the local DB; run `npm run db:reset` afterwards.

CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_vedam_cohert_dashboard}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
TMP_DIR="$(mktemp -d /tmp/f11-class-int.XXXXXX)"
trap 'rm -rf "$TMP_DIR"' EXIT

if [ -f "$REPO_ROOT/.env.local" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$REPO_ROOT/.env.local"
  set +a
fi

SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL:-http://127.0.0.1:54321}"
SUPABASE_ANON_KEY="${NEXT_PUBLIC_SUPABASE_ANON_KEY:-}"

if [ -z "$SUPABASE_ANON_KEY" ]; then
  echo "ERROR: NEXT_PUBLIC_SUPABASE_ANON_KEY not set in environment or .env.local"
  exit 2
fi

run_psql() {
  docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 "$@"
}

query_scalar() {
  docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -At -v ON_ERROR_STOP=1 -c "$1"
}

EXISTING_REPO="$(query_scalar "select count(*) from public.repositories where id = '22000000-0000-0000-0000-000000002201';")"
if [ "$EXISTING_REPO" != "0" ]; then
  echo "ERROR: Integration fixture rows already exist. Run 'npm run db:reset' first."
  exit 2
fi

TEST_EMAIL="f11-class-int@test.local"
TEST_PASSWORD="VedamTestPass123!"

# Create a real local authenticated user via GoTrue signup (anon key)
SIGNUP_STATUS="$(curl -s -o "$TMP_DIR/signup.json" -w '%{http_code}' \
  -X POST "$SUPABASE_URL/auth/v1/signup" \
  -H "apikey: $SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\"}")"

if { [ "$SIGNUP_STATUS" -lt 200 ] || [ "$SIGNUP_STATUS" -ge 300 ]; } && ! grep -q "user_already_exists" "$TMP_DIR/signup.json"; then
  echo "ERROR: GoTrue signup failed (HTTP $SIGNUP_STATUS): $(cat "$TMP_DIR/signup.json")"
  exit 2
fi

# Seed Qodo 1,200+ row scenario fixtures in local Postgres
run_psql >/dev/null <<'SQL'
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000022a1', 'techlead-int-f11@test.local'),
  ('00000000-0000-0000-0000-0000000022a2', 'gov-int-f11@test.local');

insert into public.role_grants (
  user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
)
select
  u.id,
  'technical_lead'::public.app_role,
  'global'::public.grant_scope_type,
  null,
  'F11 live integration test grant',
  '00000000-0000-0000-0000-0000000022a1',
  'active',
  '00000000-0000-0000-0000-0000000022a2',
  now()
from auth.users u
where u.email = 'f11-class-int@test.local';

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('22000000-0000-0000-0000-000000002201', 922001, 'vedam-int/repo-a-older-verified', 'https://github.com/vedam-int/repo-a-older-verified'),
  ('22000000-0000-0000-0000-000000002202', 922002, 'vedam-int/repo-b-high-volume', 'https://github.com/vedam-int/repo-b-high-volume'),
  ('22000000-0000-0000-0000-000000002203', 922003, 'vedam-int/repo-c-future-only', 'https://github.com/vedam-int/repo-c-future-only'),
  ('22000000-0000-0000-0000-000000002204', 922004, 'vedam-int/repo-d-multi-future', 'https://github.com/vedam-int/repo-d-multi-future'),
  ('22000000-0000-0000-0000-000000002205', 922005, 'vedam-int/repo-e-expired-revoked', 'https://github.com/vedam-int/repo-e-expired-revoked'),
  ('22000000-0000-0000-0000-000000002206', 922006, 'vedam-int/repo-f-empty-history', 'https://github.com/vedam-int/repo-f-empty-history'),
  ('22000000-0000-0000-0000-000000002207', 922007, 'vedam-int/repo-g-expired-listed', 'https://github.com/vedam-int/repo-g-expired-listed');

-- Repo A: older created_at (30 days ago) still-effective verified classification
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, created_at
) values (
  '22000000-0000-0000-0000-0000000022a1',
  '22000000-0000-0000-0000-000000002201',
  'verified',
  tstzrange(now() - interval '4 minutes', null),
  'Older verified classification',
  '00000000-0000-0000-0000-0000000022a1',
  now() - interval '30 days'
);

-- Repo B: 1,200 newer expired historical entries + 1 current practice entry
insert into public.repository_classifications (
  repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
)
select
  '22000000-0000-0000-0000-000000002202',
  case when gs % 2 = 0 then 'listed'::public.repository_category else 'practice'::public.repository_category end,
  tstzrange(
    now() - interval '4 minutes' + (gs * interval '10 milliseconds'),
    now() - interval '4 minutes' + ((gs + 1) * interval '10 milliseconds')
  ),
  'Bulk historical entry #' || gs,
  '00000000-0000-0000-0000-0000000022a1',
  '00000000-0000-0000-0000-0000000022a1',
  'Superseded',
  false,
  now() + (gs * interval '1 microsecond')
from generate_series(0, 1199) as gs;

insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, created_at
) values (
  '22000000-0000-0000-0000-0000000022b1',
  '22000000-0000-0000-0000-000000002202',
  'practice',
  tstzrange(now() - interval '4 minutes' + (1200 * interval '10 milliseconds'), null),
  'Current practice classification',
  '00000000-0000-0000-0000-0000000022a1',
  now() + interval '5 seconds'
);

-- Repo C: future-scheduled only
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, created_at
) values (
  '22000000-0000-0000-0000-0000000022c1',
  '22000000-0000-0000-0000-000000002203',
  'verified',
  tstzrange(now() + interval '2 days', null),
  'Future verified period',
  '00000000-0000-0000-0000-0000000022a1',
  now() + interval '10 seconds'
);

-- Repo D: current verified with scheduled revocation + two future periods
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
) values
  (
    '22000000-0000-0000-0000-0000000022d1',
    '22000000-0000-0000-0000-000000002204',
    'verified',
    tstzrange(now() - interval '3 minutes', now() + interval '3 days'),
    'Verified until scheduled end',
    '00000000-0000-0000-0000-0000000022a1',
    '00000000-0000-0000-0000-0000000022a1',
    'Scheduled downgrade',
    true,
    now() - interval '15 days'
  ),
  (
    '22000000-0000-0000-0000-0000000022d2',
    '22000000-0000-0000-0000-000000002204',
    'listed',
    tstzrange(now() + interval '3 days', now() + interval '10 days'),
    'Interim listed period',
    '00000000-0000-0000-0000-0000000022a1',
    '00000000-0000-0000-0000-0000000022a1',
    'Planned move to practice',
    false,
    now() + interval '15 seconds'
  ),
  (
    '22000000-0000-0000-0000-0000000022d3',
    '22000000-0000-0000-0000-000000002204',
    'practice',
    tstzrange(now() + interval '10 days', null),
    'Final practice period',
    '00000000-0000-0000-0000-0000000022a1',
    null,
    null,
    false,
    now() + interval '20 seconds'
  );

-- Repo E: expired revoked only
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
) values (
  '22000000-0000-0000-0000-0000000022e1',
  '22000000-0000-0000-0000-000000002205',
  'verified',
  tstzrange(now() - interval '4 minutes', now() - interval '2 minutes'),
  'Revoked verified period',
  '00000000-0000-0000-0000-0000000022a1',
  '00000000-0000-0000-0000-0000000022a1',
  'Revoked',
  true,
  now() - interval '5 days'
);

-- Repo G: expired non-revoked only
insert into public.repository_classifications (
  id, repository_id, category, effective_period, reason, decided_by, ended_by, end_reason, is_revocation, created_at
) values (
  '22000000-0000-0000-0000-0000000022f1',
  '22000000-0000-0000-0000-000000002207',
  'listed',
  tstzrange(now() - interval '4 minutes', now() - interval '1 minute'),
  'Expired listed period',
  '00000000-0000-0000-0000-0000000022a1',
  '00000000-0000-0000-0000-0000000022a1',
  'Window closed',
  false,
  now() - interval '2 days'
);

-- Curated issues on Repo A, Repo B, and Repo C for S08 verification
insert into public.curated_issues (id, repository_id, github_issue_number, title, html_url, status) values
  ('22000000-0000-0000-0000-000000002241', '22000000-0000-0000-0000-000000002201', 1, 'Issue on older verified Repo A', 'https://github.com/vedam-int/repo-a-older-verified/issues/1', 'open'),
  ('22000000-0000-0000-0000-000000002242', '22000000-0000-0000-0000-000000002202', 2, 'Issue on high-volume Repo B', 'https://github.com/vedam-int/repo-b-high-volume/issues/2', 'open'),
  ('22000000-0000-0000-0000-000000002243', '22000000-0000-0000-0000-000000002203', 3, 'Issue on future-only Repo C', 'https://github.com/vedam-int/repo-c-future-only/issues/3', 'open');

commit;
SQL

# Compile production query modules + integration test via project TypeScript
cat >"$TMP_DIR/tsconfig.int.json" <<JSON
{
  "extends": "$REPO_ROOT/tsconfig.json",
  "compilerOptions": {
    "noEmit": false,
    "outDir": "$TMP_DIR/out",
    "module": "commonjs",
    "moduleResolution": "node",
    "target": "ES2022",
    "rootDir": "$REPO_ROOT/src",
    "typeRoots": ["$REPO_ROOT/node_modules/@types"],
    "paths": {
      "@/*": ["$REPO_ROOT/src/*"]
    }
  },
  "include": [
    "$REPO_ROOT/src/features/contributions/utils/issue-domain.ts",
    "$REPO_ROOT/src/features/contributions/types/issues.ts",
    "$REPO_ROOT/src/features/contributions/queries/get-repository-classifications.ts",
    "$REPO_ROOT/src/features/contributions/queries/get-curated-issues.ts",
    "$REPO_ROOT/src/features/contributions/queries/get-repositories-governance.ts",
    "$REPO_ROOT/src/features/contributions/__tests__/f11-classification-integration.test.ts"
  ]
}
JSON

"$REPO_ROOT/node_modules/.bin/tsc" -p "$TMP_DIR/tsconfig.int.json"

# Provide a minimal @/lib/supabase/server stub solely for unused createClient()
# export while exercising getCuratedIssuesWithClient / getRepositoriesGovernanceWithClient
cat >"$TMP_DIR/register-alias.cjs" <<'JS'
const Module = require("module");
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === "@/lib/supabase/server") {
    return __dirname + "/supabase-server-stub.cjs";
  }
  return origResolve.call(this, request, parent, isMain, options);
};
JS

cat >"$TMP_DIR/supabase-server-stub.cjs" <<'JS'
exports.createClient = async function createClient() {
  throw new Error("Integration harness must pass an authenticated client via *WithClient");
};
JS

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_WS_FLAG=""
if [ "$NODE_MAJOR" -lt 22 ]; then
  NODE_WS_FLAG="--experimental-websocket"
fi

NODE_PATH="$REPO_ROOT/node_modules" \
  NEXT_PUBLIC_SUPABASE_URL="$SUPABASE_URL" \
  NEXT_PUBLIC_SUPABASE_ANON_KEY="$SUPABASE_ANON_KEY" \
  F11_INT_EMAIL="$TEST_EMAIL" \
  F11_INT_PASSWORD="$TEST_PASSWORD" \
  node $NODE_WS_FLAG -r "$TMP_DIR/register-alias.cjs" \
  "$TMP_DIR/out/features/contributions/__tests__/f11-classification-integration.test.js"
