#!/usr/bin/env bash
set -euo pipefail

# F11 Two-Session PostgreSQL Concurrency Verification Harness
#
# Verifies real multi-session transaction serialization and lock ordering in
# public.claim_issue across:
#   1. Concurrent repository archive vs claim_issue
#   2. Concurrent repository delete vs claim_issue
#   3. Active claim holding FOR SHARE lock on repository blocks concurrent archive
#   4. Concurrent cohort_membership pause vs claim_issue
#   5. Concurrent duplicate claims on the same issue (23505)
#   6. Concurrent claims on DIFFERENT issues in the same repository do NOT over-serialize
#
# Usage: Run against a freshly reset local Supabase database (`npm run db:reset`).
# Leaves committed test fixture rows in the local DB; run `npm run db:reset` afterwards.

CONTAINER="${SUPABASE_DB_CONTAINER:-supabase_db_vedam_cohert_dashboard}"
TMP_DIR="$(mktemp -d /tmp/f11-concurrency.XXXXXX)"
trap 'rm -rf "$TMP_DIR"' EXIT

run_psql() {
  docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -v ON_ERROR_STOP=1 "$@"
}

query_scalar() {
  docker exec -i "$CONTAINER" psql -U postgres -d postgres -X -At -v ON_ERROR_STOP=1 -c "$1"
}

echo "=== F11 Two-Session Concurrency Harness ==="

# Ensure fresh local database (abort if fixture user already exists)
EXISTING_USER="$(query_scalar "select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000021b1';")"
if [ "$EXISTING_USER" != "0" ]; then
  echo "ERROR: Concurrency fixture rows already exist. Run 'npm run db:reset' first."
  exit 2
fi

# Seed committed fixtures in a single transaction
run_psql >/dev/null <<'SQL'
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000021a1', 'gov1-conc@test.local'),
  ('00000000-0000-0000-0000-0000000021a2', 'gov2-conc@test.local'),
  ('00000000-0000-0000-0000-0000000021b1', 's1-conc@test.local'),
  ('00000000-0000-0000-0000-0000000021b2', 's2-conc@test.local'),
  ('00000000-0000-0000-0000-0000000021b3', 's3-conc@test.local');

insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years) values
  ('21000000-0000-0000-0000-000000002101', 'C21C', 'Cohort F11 Concurrency', 1, 'active', array[1, 2]::smallint[]);

insert into public.policies (id, key, title) values
  ('21000000-0000-0000-0000-000000002150', 'consent', 'Consent Concurrency Fixture'),
  ('21000000-0000-0000-0000-000000002151', 'issue_claims', 'Issue Claims Concurrency Fixture')
on conflict (key) do update set id = excluded.id, title = excluded.title;

insert into public.policy_versions (
  id, policy_id, version_number, status, config, effective_from, drafted_by, approved_by, approved_at
) values
  ('21000000-0000-0000-0000-000000002158', '21000000-0000-0000-0000-000000002150', 1, 'approved', '{}'::jsonb,
   now() - interval '1 day', '00000000-0000-0000-0000-0000000021a1', '00000000-0000-0000-0000-0000000021a2', now() - interval '1 day'),
  ('21000000-0000-0000-0000-000000002159', '21000000-0000-0000-0000-000000002151', 1, 'approved', '{"claim_days": 7}'::jsonb,
   now() - interval '1 day', '00000000-0000-0000-0000-0000000021a1', '00000000-0000-0000-0000-0000000021a2', now() - interval '1 day');

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status,
  consent_policy_version_id, consent_given_at, decided_by, decided_at
) values
  ('21000000-0000-0000-0000-000000002161', '00000000-0000-0000-0000-0000000021b1', '21000000-0000-0000-0000-000000002101',
   1, 'accepted', '21000000-0000-0000-0000-000000002158', now(), '00000000-0000-0000-0000-0000000021a1', now()),
  ('21000000-0000-0000-0000-000000002162', '00000000-0000-0000-0000-0000000021b2', '21000000-0000-0000-0000-000000002101',
   1, 'accepted', '21000000-0000-0000-0000-000000002158', now(), '00000000-0000-0000-0000-0000000021a1', now()),
  ('21000000-0000-0000-0000-000000002163', '00000000-0000-0000-0000-0000000021b3', '21000000-0000-0000-0000-000000002101',
   1, 'accepted', '21000000-0000-0000-0000-000000002158', now(), '00000000-0000-0000-0000-0000000021a1', now());

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status, graduated_at) values
  ('21000000-0000-0000-0000-000000002121', '21000000-0000-0000-0000-000000002101', '00000000-0000-0000-0000-0000000021b1', '21000000-0000-0000-0000-000000002161', 1, 'active', null),
  ('21000000-0000-0000-0000-000000002122', '21000000-0000-0000-0000-000000002101', '00000000-0000-0000-0000-0000000021b2', '21000000-0000-0000-0000-000000002162', 1, 'active', null),
  ('21000000-0000-0000-0000-000000002123', '21000000-0000-0000-0000-000000002101', '00000000-0000-0000-0000-0000000021b3', '21000000-0000-0000-0000-000000002163', 1, 'active', null);

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('21000000-0000-0000-0000-000000002131', 921001, 'vedam-conc/repo-1', 'https://github.com/vedam-conc/repo-1'),
  ('21000000-0000-0000-0000-000000002132', 921002, 'vedam-conc/repo-2', 'https://github.com/vedam-conc/repo-2'),
  ('21000000-0000-0000-0000-000000002133', 921003, 'vedam-conc/repo-3', 'https://github.com/vedam-conc/repo-3'),
  ('21000000-0000-0000-0000-000000002134', 921004, 'vedam-conc/repo-4', 'https://github.com/vedam-conc/repo-4');

insert into public.curated_issues (id, repository_id, github_issue_number, title, html_url, status) values
  ('21000000-0000-0000-0000-000000002141', '21000000-0000-0000-0000-000000002131', 1, 'Conc issue 1', 'https://github.com/vedam-conc/repo-1/issues/1', 'open'),
  ('21000000-0000-0000-0000-000000002142', '21000000-0000-0000-0000-000000002132', 2, 'Conc issue 2', 'https://github.com/vedam-conc/repo-2/issues/2', 'open'),
  ('21000000-0000-0000-0000-000000002143', '21000000-0000-0000-0000-000000002133', 3, 'Conc issue 3', 'https://github.com/vedam-conc/repo-3/issues/3', 'open'),
  ('21000000-0000-0000-0000-000000002144', '21000000-0000-0000-0000-000000002134', 4, 'Conc issue 4', 'https://github.com/vedam-conc/repo-4/issues/4', 'open'),
  ('21000000-0000-0000-0000-000000002145', '21000000-0000-0000-0000-000000002134', 5, 'Conc issue 5', 'https://github.com/vedam-conc/repo-4/issues/5', 'open'),
  ('21000000-0000-0000-0000-000000002146', '21000000-0000-0000-0000-000000002134', 6, 'Conc issue 6', 'https://github.com/vedam-conc/repo-4/issues/6', 'open'),
  ('21000000-0000-0000-0000-000000002147', '21000000-0000-0000-0000-000000002134', 7, 'Conc issue 7', 'https://github.com/vedam-conc/repo-4/issues/7', 'open');

commit;
SQL

PASSED=0
FAILED=0

pass() {
  PASSED=$((PASSED + 1))
  echo "PASS: $1"
}

fail() {
  FAILED=$((FAILED + 1))
  echo "FAIL: $1"
}

# ---------------------------------------------------------------------------
# Scenario 1: Concurrent repository archive vs claim_issue
# ---------------------------------------------------------------------------
run_psql >"$TMP_DIR/s1_a.log" 2>&1 <<'SQL' &
begin;
update public.repositories set is_archived = true where id = '21000000-0000-0000-0000-000000002131';
select pg_sleep(3);
commit;
SQL
PID_A=$!
sleep 1

set +e
run_psql >"$TMP_DIR/s1_b.log" 2>&1 <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b1", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002141', '21000000-0000-0000-0000-000000002121', 's1 claim');
commit;
SQL
EXIT_B=$?
set -e
wait $PID_A
S1_CLAIMS="$(query_scalar "select count(*) from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002141' and status = 'active';")"
if [ "$EXIT_B" -ne 0 ] && grep -qi "archived repository" "$TMP_DIR/s1_b.log" && [ "$S1_CLAIMS" = "0" ]; then
  pass "Scenario 1: concurrent archive blocks claim and rejects with archived repository error"
else
  fail "Scenario 1: expected archive rejection and 0 claims (exit=$EXIT_B, claims=$S1_CLAIMS). B log: $(tr '\n' ' ' < "$TMP_DIR/s1_b.log")"
fi

# ---------------------------------------------------------------------------
# Scenario 2: Concurrent repository deletion vs claim_issue
# ---------------------------------------------------------------------------
run_psql >"$TMP_DIR/s2_a.log" 2>&1 <<'SQL' &
begin;
update public.repositories set is_deleted = true where id = '21000000-0000-0000-0000-000000002132';
select pg_sleep(3);
commit;
SQL
PID_A=$!
sleep 1

set +e
run_psql >"$TMP_DIR/s2_b.log" 2>&1 <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b1", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002142', '21000000-0000-0000-0000-000000002121', 's2 claim');
commit;
SQL
EXIT_B=$?
set -e
wait $PID_A
S2_CLAIMS="$(query_scalar "select count(*) from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002142' and status = 'active';")"
if [ "$EXIT_B" -ne 0 ] && grep -qi "deleted repository" "$TMP_DIR/s2_b.log" && [ "$S2_CLAIMS" = "0" ]; then
  pass "Scenario 2: concurrent deletion blocks claim and rejects with deleted repository error"
else
  fail "Scenario 2: expected delete rejection and 0 claims (exit=$EXIT_B, claims=$S2_CLAIMS). B log: $(tr '\n' ' ' < "$TMP_DIR/s2_b.log")"
fi

# ---------------------------------------------------------------------------
# Scenario 3: Active claim holds FOR SHARE on repository and blocks archive
# ---------------------------------------------------------------------------
run_psql >"$TMP_DIR/s3_a.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b1", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002143', '21000000-0000-0000-0000-000000002121', 's3 claim');
select pg_sleep(3);
commit;
SQL
PID_A=$!
sleep 1

set +e
run_psql >"$TMP_DIR/s3_b.log" 2>&1 <<'SQL'
begin;
set local lock_timeout = '1s';
update public.repositories set is_archived = true where id = '21000000-0000-0000-0000-000000002133';
commit;
SQL
EXIT_B=$?
set -e
wait $PID_A
S3_CLAIMS="$(query_scalar "select count(*) from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002143' and status = 'active';")"
S3_ARCHIVED="$(query_scalar "select is_archived from public.repositories where id = '21000000-0000-0000-0000-000000002133';")"
if [ "$EXIT_B" -ne 0 ] && grep -qi "lock timeout" "$TMP_DIR/s3_b.log" && [ "$S3_CLAIMS" = "1" ] && [ "$S3_ARCHIVED" = "f" ]; then
  pass "Scenario 3: claim_issue holds FOR SHARE on repository and blocks concurrent archive"
else
  fail "Scenario 3: expected lock timeout on archive (exit=$EXIT_B, claims=$S3_CLAIMS, archived=$S3_ARCHIVED). B log: $(tr '\n' ' ' < "$TMP_DIR/s3_b.log")"
fi

# ---------------------------------------------------------------------------
# Scenario 4: Concurrent membership pause vs claim_issue
# ---------------------------------------------------------------------------
run_psql >"$TMP_DIR/s4_a.log" 2>&1 <<'SQL' &
begin;
select set_config('app.status_reason', 'concurrent pause', true);
update public.cohort_memberships set status = 'paused' where id = '21000000-0000-0000-0000-000000002122';
select pg_sleep(3);
commit;
SQL
PID_A=$!
sleep 1

set +e
run_psql >"$TMP_DIR/s4_b.log" 2>&1 <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b2", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002144', '21000000-0000-0000-0000-000000002122', 's4 claim');
commit;
SQL
EXIT_B=$?
set -e
wait $PID_A
S4_CLAIMS="$(query_scalar "select count(*) from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002144' and status = 'active';")"
if [ "$EXIT_B" -ne 0 ] && grep -qi "Only active members can claim issues" "$TMP_DIR/s4_b.log" && [ "$S4_CLAIMS" = "0" ]; then
  pass "Scenario 4: concurrent membership pause blocks claim and rejects inactive member"
else
  fail "Scenario 4: expected inactive member rejection and 0 claims (exit=$EXIT_B, claims=$S4_CLAIMS). B log: $(tr '\n' ' ' < "$TMP_DIR/s4_b.log")"
fi

# ---------------------------------------------------------------------------
# Scenario 5: Duplicate concurrent claims on the same issue (23505)
# ---------------------------------------------------------------------------
run_psql >"$TMP_DIR/s5_a.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b1", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002145', '21000000-0000-0000-0000-000000002121', 's5 A claim');
select pg_sleep(3);
commit;
SQL
PID_A=$!
sleep 1

set +e
run_psql >"$TMP_DIR/s5_b.log" 2>&1 <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b3", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002145', '21000000-0000-0000-0000-000000002123', 's5 B claim');
commit;
SQL
EXIT_B=$?
set -e
wait $PID_A
S5_CLAIMS="$(query_scalar "select count(*) from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002145' and status = 'active';")"
S5_OWNER="$(query_scalar "select membership_id from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002145' and status = 'active';")"
if [ "$EXIT_B" -ne 0 ] && grep -qi "issue_claims_one_active_idx" "$TMP_DIR/s5_b.log" && [ "$S5_CLAIMS" = "1" ] && [ "$S5_OWNER" = "21000000-0000-0000-0000-000000002121" ]; then
  pass "Scenario 5: concurrent duplicate claim on same issue serializes and rejects second claimant (23505)"
else
  fail "Scenario 5: expected unique conflict (exit=$EXIT_B, claims=$S5_CLAIMS, owner=$S5_OWNER). B log: $(tr '\n' ' ' < "$TMP_DIR/s5_b.log")"
fi

# ---------------------------------------------------------------------------
# Scenario 6: Parallel claims on DIFFERENT issues in the same repository succeed
# ---------------------------------------------------------------------------
run_psql >"$TMP_DIR/s6_a.log" 2>&1 <<'SQL' &
begin;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b1", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002146', '21000000-0000-0000-0000-000000002121', 's6 A claim');
select pg_sleep(3);
commit;
SQL
PID_A=$!
sleep 1

set +e
run_psql >"$TMP_DIR/s6_b.log" 2>&1 <<'SQL'
begin;
set local lock_timeout = '1s';
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000021b3", "role": "authenticated"}';
select public.claim_issue('21000000-0000-0000-0000-000000002147', '21000000-0000-0000-0000-000000002123', 's6 B claim');
commit;
SQL
EXIT_B=$?
set -e
wait $PID_A
S6_A_CLAIMS="$(query_scalar "select count(*) from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002146' and status = 'active';")"
S6_B_CLAIMS="$(query_scalar "select count(*) from public.issue_claims where issue_id = '21000000-0000-0000-0000-000000002147' and status = 'active';")"
if [ "$EXIT_B" = "0" ] && [ "$S6_A_CLAIMS" = "1" ] && [ "$S6_B_CLAIMS" = "1" ]; then
  pass "Scenario 6: concurrent claims on distinct issues in same repo proceed without over-serialization"
else
  fail "Scenario 6: expected both claims to succeed within lock_timeout (exit=$EXIT_B, A=$S6_A_CLAIMS, B=$S6_B_CLAIMS). B log: $(tr '\n' ' ' < "$TMP_DIR/s6_b.log")"
fi

echo "=== SUMMARY: $PASSED passed, $FAILED failed ==="
echo "Note: Run 'npm run db:reset' to clean committed concurrency test fixtures."

if [ "$FAILED" -gt 0 ]; then
  exit 1
fi
