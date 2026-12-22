-- F11 Find Suitable Issues & Repository Eligibility Display:
-- Verifies issue claiming, policy_blocked behavior, Gap 1 (archived/deleted
-- repository claim protection), Gap 2 (issue_claims immutability & server-managed
-- ended_at), expired claim reclamation (R11.3), repository classification
-- non-retroactivity, track-scoped curation RLS, and private EXECUTE hardening.
begin;

create extension if not exists pgtap with schema extensions;

select plan(39);

-- ---------------------------------------------------------------------------
-- Isolated test fixtures (rolled back at end of transaction)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000011a1', 'gov1-f11@test.local'),
  ('00000000-0000-0000-0000-0000000011a2', 'gov2-f11@test.local'),
  ('00000000-0000-0000-0000-0000000011b1', 'student1-f11@test.local'),
  ('00000000-0000-0000-0000-0000000011b2', 'student2-f11@test.local'),
  ('00000000-0000-0000-0000-0000000011b3', 'grad-f11@test.local'),
  ('00000000-0000-0000-0000-0000000011b4', 'paused-f11@test.local'),
  ('00000000-0000-0000-0000-0000000011c1', 'techlead-f11@test.local'),
  ('00000000-0000-0000-0000-0000000011c2', 'tracklead-a-f11@test.local');

insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years) values
  ('10000000-0000-0000-0000-000000001101', 'C11', 'Cohort F11 Test', 1, 'active', array[1, 2]::smallint[]);

insert into public.tracks (id, code, name, summary, sort_order) values
  ('10000000-0000-0000-0000-000000001111', 'f11_track_a', 'F11 Track A', 'Web & Apps', 101),
  ('10000000-0000-0000-0000-000000001112', 'f11_track_b', 'F11 Track B', 'Systems & DevOps', 102);

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000001150', 'consent', 'Consent (Test Fixture)');

insert into public.policy_versions (
  id, policy_id, version_number, status, config, effective_from, drafted_by, approved_by, approved_at
) values (
  '10000000-0000-0000-0000-000000001159',
  '10000000-0000-0000-0000-000000001150',
  1,
  'approved',
  '{}'::jsonb,
  now() - interval '1 day',
  '00000000-0000-0000-0000-0000000011a1',
  '00000000-0000-0000-0000-0000000011a2',
  now() - interval '1 day'
);

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status,
  consent_policy_version_id, consent_given_at, decided_by, decided_at
) values
  ('10000000-0000-0000-0000-000000001161', '00000000-0000-0000-0000-0000000011b1', '10000000-0000-0000-0000-000000001101',
   1, 'accepted', '10000000-0000-0000-0000-000000001159', now(), '00000000-0000-0000-0000-0000000011a1', now()),
  ('10000000-0000-0000-0000-000000001162', '00000000-0000-0000-0000-0000000011b2', '10000000-0000-0000-0000-000000001101',
   2, 'accepted', '10000000-0000-0000-0000-000000001159', now(), '00000000-0000-0000-0000-0000000011a1', now()),
  ('10000000-0000-0000-0000-000000001163', '00000000-0000-0000-0000-0000000011b3', '10000000-0000-0000-0000-000000001101',
   2, 'accepted', '10000000-0000-0000-0000-000000001159', now(), '00000000-0000-0000-0000-0000000011a1', now()),
  ('10000000-0000-0000-0000-000000001164', '00000000-0000-0000-0000-0000000011b4', '10000000-0000-0000-0000-000000001101',
   2, 'accepted', '10000000-0000-0000-0000-000000001159', now(), '00000000-0000-0000-0000-0000000011a1', now());

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status, graduated_at) values
  ('10000000-0000-0000-0000-000000001121', '10000000-0000-0000-0000-000000001101', '00000000-0000-0000-0000-0000000011b1', '10000000-0000-0000-0000-000000001161', 1, 'active', null),
  ('10000000-0000-0000-0000-000000001122', '10000000-0000-0000-0000-000000001101', '00000000-0000-0000-0000-0000000011b2', '10000000-0000-0000-0000-000000001162', 2, 'active', null),
  ('10000000-0000-0000-0000-000000001123', '10000000-0000-0000-0000-000000001101', '00000000-0000-0000-0000-0000000011b3', '10000000-0000-0000-0000-000000001163', 2, 'graduated', now() - interval '1 day'),
  ('10000000-0000-0000-0000-000000001124', '10000000-0000-0000-0000-000000001101', '00000000-0000-0000-0000-0000000011b4', '10000000-0000-0000-0000-000000001164', 2, 'paused', null);

insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000011a1', 'governance', 'global', null, 'f11 fixture',
   '00000000-0000-0000-0000-0000000011c1', 'active', '00000000-0000-0000-0000-0000000011a2', now()),
  ('00000000-0000-0000-0000-0000000011c1', 'technical_lead', 'global', null, 'f11 fixture',
   '00000000-0000-0000-0000-0000000011a1', 'active', '00000000-0000-0000-0000-0000000011a2', now()),
  ('00000000-0000-0000-0000-0000000011c2', 'track_lead', 'track', '10000000-0000-0000-0000-000000001111', 'f11 fixture',
   '00000000-0000-0000-0000-0000000011a1', 'active', '00000000-0000-0000-0000-0000000011a2', now());

insert into public.repositories (id, github_repo_id, full_name, html_url, is_archived, is_deleted) values
  ('10000000-0000-0000-0000-000000001131', 911001, 'vedam-test/active-repo', 'https://github.com/vedam-test/active-repo', false, false),
  ('10000000-0000-0000-0000-000000001132', 911002, 'vedam-test/archived-repo', 'https://github.com/vedam-test/archived-repo', true, false),
  ('10000000-0000-0000-0000-000000001133', 911003, 'vedam-test/deleted-repo', 'https://github.com/vedam-test/deleted-repo', false, true);

insert into public.curated_issues (id, repository_id, github_issue_number, title, html_url, track_id, difficulty, status) values
  ('10000000-0000-0000-0000-000000001141', '10000000-0000-0000-0000-000000001131', 101, 'Open active issue 1', 'https://github.com/vedam-test/active-repo/issues/101', '10000000-0000-0000-0000-000000001111', 'standard', 'open'),
  ('10000000-0000-0000-0000-000000001142', '10000000-0000-0000-0000-000000001131', 102, 'Closed issue', 'https://github.com/vedam-test/active-repo/issues/102', '10000000-0000-0000-0000-000000001111', 'foundation', 'closed'),
  ('10000000-0000-0000-0000-000000001143', '10000000-0000-0000-0000-000000001132', 103, 'Archived repo issue', 'https://github.com/vedam-test/archived-repo/issues/103', '10000000-0000-0000-0000-000000001111', 'standard', 'open'),
  ('10000000-0000-0000-0000-000000001144', '10000000-0000-0000-0000-000000001133', 104, 'Deleted repo issue', 'https://github.com/vedam-test/deleted-repo/issues/104', '10000000-0000-0000-0000-000000001111', 'standard', 'open'),
  ('10000000-0000-0000-0000-000000001145', '10000000-0000-0000-0000-000000001131', 105, 'Open active issue 2 (for completion)', 'https://github.com/vedam-test/active-repo/issues/105', '10000000-0000-0000-0000-000000001111', 'stretch', 'open'),
  ('10000000-0000-0000-0000-000000001146', '10000000-0000-0000-0000-000000001131', 106, 'Open active issue 3 (for expiry)', 'https://github.com/vedam-test/active-repo/issues/106', '10000000-0000-0000-0000-000000001111', 'standard', 'open'),
  ('10000000-0000-0000-0000-000000001147', '10000000-0000-0000-0000-000000001131', 107, 'Stale curated issue', 'https://github.com/vedam-test/active-repo/issues/107', '10000000-0000-0000-0000-000000001111', 'standard', 'stale');

-- ---------------------------------------------------------------------------
-- 1. Missing issue_claims policy blocks claiming (policy_blocked)
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011b1", "role": "authenticated"}';

select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001141', '10000000-0000-0000-0000-000000001121', 'blocked test') $$,
  'P0001',
  null,
  'claim_issue fails closed when no approved issue_claims policy is effective'
);

reset role;

-- Seed isolated approved issue_claims policy for test transaction only
insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000001151', 'issue_claims', 'Issue Claim Duration Policy (Test Fixture)')
on conflict (key) do update set id = excluded.id, title = excluded.title;

insert into public.policy_versions (
  id, policy_id, version_number, status, config, effective_from, drafted_by, approved_by, approved_at
) values (
  '10000000-0000-0000-0000-000000001152',
  '10000000-0000-0000-0000-000000001151',
  1,
  'approved',
  '{"claim_days": 7}'::jsonb,
  now() - interval '1 day',
  '00000000-0000-0000-0000-0000000011a1',
  '00000000-0000-0000-0000-0000000011a2',
  now() - interval '1 day'
);

-- ---------------------------------------------------------------------------
-- 2. Valid claim, cross-user protection, closed/archived/deleted repo checks
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011b1", "role": "authenticated"}';

select lives_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001141', '10000000-0000-0000-0000-000000001121', 'Starting work') $$,
  'active student can claim an open issue in an active repository'
);

select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001145', '10000000-0000-0000-0000-000000001122', 'spoofed') $$,
  '42501',
  'Claims are made from your own membership',
  'student cannot claim an issue using another student''s membership_id'
);

select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001142', '10000000-0000-0000-0000-000000001121', 'closed') $$,
  'P0001',
  'Issue 10000000-0000-0000-0000-000000001142 is not open',
  'student cannot claim a closed issue'
);

-- Gap 1: archived repository rejection
select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001143', '10000000-0000-0000-0000-000000001121', 'archived') $$,
  'P0001',
  'Cannot claim an issue in an archived repository',
  'Gap 1: claim_issue rejects an open issue in an archived repository'
);

-- Gap 1: deleted repository rejection
select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001144', '10000000-0000-0000-0000-000000001121', 'deleted') $$,
  'P0001',
  'Cannot claim an issue in a deleted repository',
  'Gap 1: claim_issue rejects an open issue in a deleted repository'
);

select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001147', '10000000-0000-0000-0000-000000001121', 'stale') $$,
  'P0001',
  'Issue 10000000-0000-0000-0000-000000001147 is not open',
  'student cannot claim a stale curated issue'
);

reset role;

-- Graduated (non-active) member cannot claim
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011b3", "role": "authenticated"}';

select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001145', '10000000-0000-0000-0000-000000001123', 'grad') $$,
  'P0001',
  'Only active members can claim issues',
  'non-active (graduated) member cannot claim an issue'
);

reset role;

-- Paused (non-active) member cannot claim
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011b4", "role": "authenticated"}';

select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001145', '10000000-0000-0000-0000-000000001124', 'paused') $$,
  'P0001',
  'Only active members can claim issues',
  'paused member cannot claim an issue'
);

reset role;

-- Concurrent active claim conflict (23505) and unauthorized update rejection
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011b2", "role": "authenticated"}';

select throws_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001141', '10000000-0000-0000-0000-000000001122', 'race') $$,
  '23505',
  null,
  'second student cannot claim an issue with an unexpired active claim'
);

update public.issue_claims
set status = 'released'
where issue_id = '10000000-0000-0000-0000-000000001141';

select is(
  (select status::text from public.issue_claims where issue_id = '10000000-0000-0000-0000-000000001141' limit 1),
  'active',
  'Gap 2: unauthorized student cannot release another member''s active claim'
);

reset role;

-- ---------------------------------------------------------------------------
-- 3. Gap 2: Live authenticated immutability & lifecycle probes on issue_claims
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011b1", "role": "authenticated"}';

select throws_ok(
  $$ update public.issue_claims
     set status = 'released', issue_id = '10000000-0000-0000-0000-000000001145'
     where issue_id = '10000000-0000-0000-0000-000000001141' and status = 'active' $$,
  '42501',
  'Issue claim identity and timing fields are immutable',
  'Gap 2: owner cannot mutate issue_id while releasing claim'
);

select throws_ok(
  $$ update public.issue_claims
     set status = 'released', membership_id = '10000000-0000-0000-0000-000000001122'
     where issue_id = '10000000-0000-0000-0000-000000001141' and status = 'active' $$,
  '42501',
  'Issue claim identity and timing fields are immutable',
  'Gap 2: owner cannot mutate membership_id while releasing claim'
);

select throws_ok(
  $$ update public.issue_claims
     set status = 'released', claimed_at = now() - interval '30 days'
     where issue_id = '10000000-0000-0000-0000-000000001141' and status = 'active' $$,
  '42501',
  'Issue claim identity and timing fields are immutable',
  'Gap 2: owner cannot mutate claimed_at while releasing claim'
);

select throws_ok(
  $$ update public.issue_claims
     set status = 'released', expires_at = now() + interval '99 days'
     where issue_id = '10000000-0000-0000-0000-000000001141' and status = 'active' $$,
  '42501',
  'Issue claim identity and timing fields are immutable',
  'Gap 2: owner cannot mutate expires_at while releasing claim'
);

select throws_ok(
  $$ update public.issue_claims
     set status = 'released', ended_at = '2020-01-01T00:00:00Z'::timestamptz
     where issue_id = '10000000-0000-0000-0000-000000001141' and status = 'active' $$,
  '42501',
  'ended_at is server-managed and cannot be set directly',
  'Gap 2: owner cannot spoof or backdate ended_at directly'
);

select throws_ok(
  $$ update public.issue_claims
     set status = 'active', note = 'still active edit'
     where issue_id = '10000000-0000-0000-0000-000000001141' and status = 'active' $$,
  '42501',
  'Claimants can only release or complete an active claim',
  'Gap 2: owner cannot bypass transition rules by keeping status active'
);

select lives_ok(
  $$ update public.issue_claims
     set status = 'released'
     where issue_id = '10000000-0000-0000-0000-000000001141' and status = 'active' $$,
  'Gap 2: owner can release their own active claim without supplying ended_at'
);

select ok(
  exists (
    select 1 from public.issue_claims
    where issue_id = '10000000-0000-0000-0000-000000001141'
      and status = 'released'
      and ended_at is not null
  ),
  'Gap 2: releasing a claim server-stamps ended_at consistently'
);

-- Owner attempts to reactivate the released claim via direct update (RLS filters out row)
update public.issue_claims
set status = 'active'
where issue_id = '10000000-0000-0000-0000-000000001141';

select is(
  (select status::text from public.issue_claims where issue_id = '10000000-0000-0000-0000-000000001141' limit 1),
  'released',
  'Gap 2: owner cannot reactivate a released claim through direct update'
);

-- Owner can complete their own active claim
select lives_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001145', '10000000-0000-0000-0000-000000001121', 'Working on PR') $$,
  'student can claim issue 2 for completion test'
);

select lives_ok(
  $$ update public.issue_claims
     set status = 'completed', note = 'PR submitted'
     where issue_id = '10000000-0000-0000-0000-000000001145' and status = 'active' $$,
  'Gap 2: owner can complete their own active claim and update note'
);

select ok(
  exists (
    select 1 from public.issue_claims
    where issue_id = '10000000-0000-0000-0000-000000001145'
      and status = 'completed'
      and ended_at is not null
  ),
  'Gap 2: completing a claim server-stamps ended_at'
);

reset role;

-- Even direct non-RLS update cannot reactivate an ended claim (trigger defense in depth)
select throws_ok(
  $$ update public.issue_claims
     set status = 'active', ended_at = null
     where issue_id = '10000000-0000-0000-0000-000000001141' $$,
  '42501',
  'Ended issue claims cannot be modified or reactivated',
  'Gap 2: trigger blocks reactivating an ended claim even outside RLS'
);

-- ---------------------------------------------------------------------------
-- 4. R11.3: Expired active claim is atomically expired & reclaimable
-- ---------------------------------------------------------------------------

insert into public.issue_claims (issue_id, membership_id, status, note, claimed_at, expires_at) values
  ('10000000-0000-0000-0000-000000001146', '10000000-0000-0000-0000-000000001121', 'active', 'stale claim',
   now() - interval '10 days', now() - interval '1 day');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011b2", "role": "authenticated"}';

select lives_ok(
  $$ select public.claim_issue('10000000-0000-0000-0000-000000001146', '10000000-0000-0000-0000-000000001122', 'reclaimed stale issue') $$,
  'R11.3: active student can reclaim an issue whose prior active claim has expired'
);

select ok(
  exists (
    select 1 from public.issue_claims
    where issue_id = '10000000-0000-0000-0000-000000001146'
      and membership_id = '10000000-0000-0000-0000-000000001121'
      and status = 'expired'
      and ended_at is not null
  ) and exists (
    select 1 from public.issue_claims
    where issue_id = '10000000-0000-0000-0000-000000001146'
      and membership_id = '10000000-0000-0000-0000-000000001122'
      and status = 'active'
      and ended_at is null
  ),
  'R11.3: stale claim transitioned to expired with ended_at and new active claim inserted'
);

-- ---------------------------------------------------------------------------
-- 5. W05 Governance: Repository classification & track-scoped curation RLS
-- ---------------------------------------------------------------------------

-- Ordinary student cannot classify a repository
select throws_ok(
  $$ select public.classify_repository('10000000-0000-0000-0000-000000001131', 'verified', 'unauthorized') $$,
  '42501',
  null,
  'student cannot classify a repository'
);

reset role;

-- Technical lead can classify forward-dated, but cannot classify retroactively
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011c1", "role": "authenticated"}';

select lives_ok(
  $$ select public.classify_repository('10000000-0000-0000-0000-000000001131', 'verified', 'Initial verification') $$,
  'technical_lead can classify a repository forward-dated'
);

select throws_ok(
  $$ select public.classify_repository('10000000-0000-0000-0000-000000001132', 'verified', 'Retroactive attempt', now() - interval '1 hour') $$,
  'P0001',
  'Repository eligibility cannot start retroactively',
  'classify_repository rejects retroactive effective_from dates on initial classification'
);

select lives_ok(
  $$ select public.classify_repository('10000000-0000-0000-0000-000000001131', 'listed', 'Downgrade after maintainer change', now() + interval '1 second') $$,
  'technical_lead can revoke verified status forward-dated'
);

select ok(
  exists (
    select 1 from public.repository_classifications
    where repository_id = '10000000-0000-0000-0000-000000001131'
      and category = 'verified'
      and is_revocation = true
      and not upper_inf(effective_period)
  ) and exists (
    select 1 from public.repository_classifications
    where repository_id = '10000000-0000-0000-0000-000000001131'
      and category = 'listed'
      and upper_inf(effective_period)
  ),
  'reclassifying from verified to listed marks prior period as revocation and preserves history'
);

reset role;

-- Track lead scoped to Track A can curate in Track A but not Track B
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000011c2", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.curated_issues (repository_id, github_issue_number, title, html_url, track_id, difficulty, status, curated_by)
     values ('10000000-0000-0000-0000-000000001131', 201, 'Track A curated issue', 'https://github.com/vedam-test/active-repo/issues/201',
             '10000000-0000-0000-0000-000000001111', 'foundation', 'open', '00000000-0000-0000-0000-0000000011c2') $$,
  'track_lead can curate an issue within their scoped track'
);

select throws_ok(
  $$ insert into public.curated_issues (repository_id, github_issue_number, title, html_url, track_id, difficulty, status, curated_by)
     values ('10000000-0000-0000-0000-000000001131', 202, 'Track B unauthorized issue', 'https://github.com/vedam-test/active-repo/issues/202',
             '10000000-0000-0000-0000-000000001112', 'foundation', 'open', '00000000-0000-0000-0000-0000000011c2') $$,
  '42501',
  null,
  'track_lead cannot curate an issue outside their scoped track'
);

select throws_ok(
  $$ update public.curated_issues
     set repository_id = '10000000-0000-0000-0000-000000001132'
     where repository_id = '10000000-0000-0000-0000-000000001131' and github_issue_number = 201 $$,
  'P0001',
  'Curated issue repository and issue number are immutable',
  'track_lead cannot reassign repository_id of an existing curated issue'
);

select throws_ok(
  $$ update public.curated_issues
     set github_issue_number = 999
     where repository_id = '10000000-0000-0000-0000-000000001131' and github_issue_number = 201 $$,
  'P0001',
  'Curated issue repository and issue number are immutable',
  'track_lead cannot mutate github_issue_number of an existing curated issue'
);

select lives_ok(
  $$ update public.curated_issues
     set title = 'Track A curated issue (updated)'
     where repository_id = '10000000-0000-0000-0000-000000001131' and github_issue_number = 201 $$,
  'track_lead can update mutable fields (title) on an existing curated issue'
);

reset role;

select throws_ok(
  $$ update public.curated_issues
     set repository_id = '10000000-0000-0000-0000-000000001132'
     where id = '10000000-0000-0000-0000-000000001141' $$,
  'P0001',
  'Curated issue repository and issue number are immutable',
  'trigger blocks repository_id reassignment on curated_issues even outside RLS'
);

-- ---------------------------------------------------------------------------
-- 6. Private schema EXECUTE & RPC hardening preserved
-- ---------------------------------------------------------------------------

select ok(
  has_function_privilege('authenticated', 'private.guard_issue_claim_update()', 'execute')
  and has_function_privilege('authenticated', 'private.guard_curated_issue_identity()', 'execute')
  and not has_function_privilege('authenticated', 'private.resolve_issue_claim_days(timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'private.ensure_wallet(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.record_audit(text, text, uuid, uuid, text, uuid, jsonb, text)', 'execute')
  and not has_function_privilege('authenticated', 'private.apply_repository_classification(uuid, public.repository_category, text, timestamptz, uuid, uuid)', 'execute'),
  'private EXECUTE hardening preserved (only trigger helpers granted; policy resolver and mutators remain revoked)'
);

select ok(
  has_function_privilege('authenticated', 'public.claim_issue(uuid, uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.claim_issue(uuid, uuid, text)', 'execute'),
  'public.claim_issue is executable by authenticated users only, not anon'
);

select * from finish();

rollback;
