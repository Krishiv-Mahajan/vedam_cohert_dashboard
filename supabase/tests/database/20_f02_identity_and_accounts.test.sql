-- F02 Integration Test: Identity, Profiles, Contact Details & Identity Linking
-- Verifies profile self-update, field constraints, contact details pod sharing privacy,
-- Decision D08 gating, institutional identity uniqueness and immutability,
-- GitHub account immutable IDs and handle rename history logging, and staff revocation.

begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---------------------------------------------------------------------------
-- Setup Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('f2000000-0000-0000-0000-000000000001', 'alice_student@vedam.test'),
  ('f2000000-0000-0000-0000-000000000002', 'bob_foreign@vedam.test'),
  ('f2000000-0000-0000-0000-000000000003', 'charlie_podmate@vedam.test'),
  ('f2000000-0000-0000-0000-000000000004', 'dave_otherpod@vedam.test'),
  ('f2000000-0000-0000-0000-000000000005', 'eve_staff@vedam.test'),
  ('f2000000-0000-0000-0000-000000000006', 'frank_officer@vedam.test')
on conflict do nothing;

-- Ensure profiles exist with baseline details
update public.profiles
set full_name = 'Alice Student', display_name = 'Alice'
where id = 'f2000000-0000-0000-0000-000000000001';

update public.profiles
set full_name = 'Bob Foreign', display_name = 'Bob'
where id = 'f2000000-0000-0000-0000-000000000002';

-- Cohort: intake 995
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('f2100000-0000-0000-0000-000000000001', 'F02TEST', 'F02 Identity Test Cohort', 995, array[1]::smallint[])
on conflict do nothing;

-- Track & Cohort Track for pod creation
insert into public.cohort_tracks (id, cohort_id, track_id, status)
select 'f2150000-0000-0000-0000-000000000001', 'f2100000-0000-0000-0000-000000000001', id, 'open'
from public.tracks where code = 'web_apps'
limit 1
on conflict do nothing;

-- Applications (to satisfy cohort_memberships foreign key)
insert into public.applications (id, applicant_id, cohort_id, academic_year, status) values
  ('f2250000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', 'f2100000-0000-0000-0000-000000000001', 1, 'draft'),
  ('f2250000-0000-0000-0000-000000000003', 'f2000000-0000-0000-0000-000000000003', 'f2100000-0000-0000-0000-000000000001', 1, 'draft'),
  ('f2250000-0000-0000-0000-000000000004', 'f2000000-0000-0000-0000-000000000004', 'f2100000-0000-0000-0000-000000000001', 1, 'draft')
on conflict do nothing;

-- Memberships for Alice, Charlie, Dave
insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('f2300000-0000-0000-0000-000000000001', 'f2100000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', 'f2250000-0000-0000-0000-000000000001', 1, 'active'),
  ('f2300000-0000-0000-0000-000000000003', 'f2100000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000003', 'f2250000-0000-0000-0000-000000000003', 1, 'active'),
  ('f2300000-0000-0000-0000-000000000004', 'f2100000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000004', 'f2250000-0000-0000-0000-000000000004', 1, 'active')
on conflict do nothing;

-- Pod 1 (Alice & Charlie) and Pod 2 (Dave)
insert into public.pods (id, cohort_id, cohort_track_id, name, status) values
  ('f2400000-0000-0000-0000-000000000001', 'f2100000-0000-0000-0000-000000000001', 'f2150000-0000-0000-0000-000000000001', 'Pod Alpha', 'active'),
  ('f2400000-0000-0000-0000-000000000002', 'f2100000-0000-0000-0000-000000000001', 'f2150000-0000-0000-0000-000000000001', 'Pod Beta', 'active')
on conflict do nothing;

insert into public.pod_memberships (pod_id, membership_id, cohort_id, assignment_reason, assigned_by) values
  ('f2400000-0000-0000-0000-000000000001', 'f2300000-0000-0000-0000-000000000001', 'f2100000-0000-0000-0000-000000000001', 'Initial pod placement', 'f2000000-0000-0000-0000-000000000001'),
  ('f2400000-0000-0000-0000-000000000001', 'f2300000-0000-0000-0000-000000000003', 'f2100000-0000-0000-0000-000000000001', 'Initial pod placement', 'f2000000-0000-0000-0000-000000000001'),
  ('f2400000-0000-0000-0000-000000000002', 'f2300000-0000-0000-0000-000000000004', 'f2100000-0000-0000-0000-000000000001', 'Initial pod placement', 'f2000000-0000-0000-0000-000000000001')
on conflict do nothing;

-- Staff role grant for Eve (initially active, requested by Frank, decided by Alice)
insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values (
  'f2500000-0000-0000-0000-000000000001',
  'f2000000-0000-0000-0000-000000000005',
  'curriculum_lead',
  'cohort',
  'f2100000-0000-0000-0000-000000000001',
  'Cohort lead for F02 tests',
  'f2000000-0000-0000-0000-000000000006',
  'active',
  'f2000000-0000-0000-0000-000000000001',
  now()
) on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Tests: Profiles & Profile Contact Details
-- ---------------------------------------------------------------------------

-- Test 1: User Alice updates her own profile under RLS
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000001", "role": "authenticated"}';

update public.profiles
set full_name = 'Alice Updated', bio = 'Software engineering student'
where id = 'f2000000-0000-0000-0000-000000000001';

select is(
  (select full_name from public.profiles where id = 'f2000000-0000-0000-0000-000000000001'),
  'Alice Updated',
  'Test 1: User Alice successfully updates own profile under RLS'
);

-- Test 2: User Bob cannot update Alice's profile (RLS isolates mutations)
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000002", "role": "authenticated"}';

update public.profiles
set full_name = 'Hacked By Bob'
where id = 'f2000000-0000-0000-0000-000000000001';

-- Reset role to superuser to verify Alice's profile is untampered
reset role;

select is(
  (select full_name from public.profiles where id = 'f2000000-0000-0000-0000-000000000001'),
  'Alice Updated',
  'Test 2: Bob cannot modify Alice profile (RLS prevents foreign mutation)'
);

-- Test 3: Users cannot delete profiles under authenticated role
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000001", "role": "authenticated"}';

delete from public.profiles where id = 'f2000000-0000-0000-0000-000000000001';

select is(
  (select count(*) from public.profiles where id = 'f2000000-0000-0000-0000-000000000001'),
  1::bigint,
  'Test 3: Profile deletion under authenticated role is prevented by RLS'
);

-- Test 4: Alice manages own contact details (insert / upsert under RLS)
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000001", "role": "authenticated"}';

insert into public.profile_contact_details (user_id, phone, personal_email, share_with_pod)
values ('f2000000-0000-0000-0000-000000000001', '+91 98765 43210', 'alice.personal@vedam.test', false)
on conflict (user_id) do update set
  phone = excluded.phone,
  personal_email = excluded.personal_email,
  share_with_pod = excluded.share_with_pod;

select is(
  (select phone from public.profile_contact_details where user_id = 'f2000000-0000-0000-0000-000000000001'),
  '+91 98765 43210',
  'Test 4: Alice successfully manages own contact details'
);

-- Test 5: Check constraint on phone length (> 32 chars rejected)
reset role;
select throws_matching(
  $$ insert into public.profile_contact_details (user_id, phone)
     values ('f2000000-0000-0000-0000-000000000001', '+91123456789012345678901234567890123')
     on conflict (user_id) do update set phone = excluded.phone $$,
  'violates check constraint "profile_contact_details_phone_check"',
  'Test 5: Phone number exceeding 32 chars is rejected by check constraint'
);

-- Test 6: Pod Contact Privacy: Charlie (fellow pod peer) cannot view Alice contact details when share_with_pod = false
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000003", "role": "authenticated"}';

select is(
  (select count(*) from public.profile_contact_details where user_id = 'f2000000-0000-0000-0000-000000000001'),
  0::bigint,
  'Test 6: Fellow podmate cannot see contact details when share_with_pod is false'
);

-- Test 7: When Alice sets share_with_pod = true, Charlie (fellow pod peer) CAN see contact details
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000001", "role": "authenticated"}';

update public.profile_contact_details
set share_with_pod = true
where user_id = 'f2000000-0000-0000-0000-000000000001';

set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000003", "role": "authenticated"}';

select is(
  (select count(*) from public.profile_contact_details where user_id = 'f2000000-0000-0000-0000-000000000001'),
  1::bigint,
  'Test 7: Fellow podmate CAN see contact details when share_with_pod is true'
);

-- Test 8: Dave (foreign pod peer in Pod Beta) CANNOT see Alice contact details even when share_with_pod = true
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000004", "role": "authenticated"}';

select is(
  (select count(*) from public.profile_contact_details where user_id = 'f2000000-0000-0000-0000-000000000001'),
  0::bigint,
  'Test 8: Foreign pod member CANNOT see contact details even if share_with_pod is true'
);

-- ---------------------------------------------------------------------------
-- Tests: Identity Linking & Decision D08 Gating
-- ---------------------------------------------------------------------------

reset role;

-- Test 9: Decision D08 gating on institutional_identities
select throws_matching(
  $$ insert into public.institutional_identities (user_id, provider, subject, email, status)
     values ('f2000000-0000-0000-0000-000000000001', 'google_workspace', 'sub_123', 'alice@univ.edu', 'pending') $$,
  'policy decision D08',
  'Test 9: Inserting institutional identity is blocked while D08 is open'
);

-- Test 10: Decision D08 gating on github_accounts
select throws_matching(
  $$ insert into public.github_accounts (user_id, github_user_id, login, status)
     values ('f2000000-0000-0000-0000-000000000001', 11223344, 'alicerepo', 'active') $$,
  'policy decision D08',
  'Test 10: Inserting github account is blocked while D08 is open'
);

-- Resolve D08 within this test transaction to test post-ratification invariants
insert into public.policies (id, key, title) values
  ('f2050000-0000-0000-0000-000000000001', 'identity_auth', 'Authentication and GitHub Access Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'f2060000-0000-0000-0000-000000000001',
  'f2050000-0000-0000-0000-000000000001',
  1,
  'approved',
  'f2000000-0000-0000-0000-000000000005',
  'f2000000-0000-0000-0000-000000000006',
  now(),
  now()
) on conflict do nothing;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = (select id from public.policy_versions limit 1),
    resolved_by = 'f2000000-0000-0000-0000-000000000001',
    resolved_at = now(),
    resolution_notes = 'Test fixture resolution for D08'
where code = 'D08';

-- Test 11: Institutional identity uniqueness (same institutional email cannot link to two active members)
insert into public.institutional_identities (id, user_id, provider, subject, email, status, verified_at)
values ('f2600000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', 'google_workspace', 'sub_alice_1', 'alice@univ.edu', 'verified', now());

select throws_matching(
  $$ insert into public.institutional_identities (user_id, provider, subject, email, status, verified_at)
     values ('f2000000-0000-0000-0000-000000000002', 'google_workspace', 'sub_bob_2', 'alice@univ.edu', 'verified', now()) $$,
  'duplicate key value violates unique constraint "institutional_identities_email_idx"',
  'Test 11: Duplicate institutional email across members is rejected by unique index'
);

-- Test 12: Immutability of institutional identity links (cannot mutate subject/user on update)
select throws_matching(
  $$ update public.institutional_identities
     set subject = 'tampered_sub'
     where id = 'f2600000-0000-0000-0000-000000000001' $$,
  'Identity links are immutable; revoke and re-verify instead',
  'Test 12: Mutating subject on institutional identity is blocked by trigger'
);

-- Test 13: GitHub account insert and rename logging in github_login_history
insert into public.github_accounts (id, user_id, github_user_id, login, status)
values ('f2700000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', 55667788, 'alice_init', 'active');

-- Verify initial login history entry
select is(
  (select login from public.github_login_history where github_account_id = 'f2700000-0000-0000-0000-000000000001' limit 1),
  'alice_init',
  'Test 13a: Initial login recorded in github_login_history'
);

-- Rename GitHub login from 'alice_init' to 'alice_renamed'
update public.github_accounts
set login = 'alice_renamed'
where id = 'f2700000-0000-0000-0000-000000000001';

-- Post-condition: both logins exist in history while immutable github_user_id is preserved
select is(
  (select count(*) from public.github_login_history where github_account_id = 'f2700000-0000-0000-0000-000000000001'),
  2::bigint,
  'Test 13b: Login rename automatically records second entry in github_login_history'
);

-- Test 14: GitHub identity immutability (cannot reassign github_user_id)
select throws_matching(
  $$ update public.github_accounts
     set github_user_id = 99999999
     where id = 'f2700000-0000-0000-0000-000000000001' $$,
  'GitHub identity links are immutable; unlink and link again',
  'Test 14: Mutating immutable github_user_id is blocked by trigger'
);

-- ---------------------------------------------------------------------------
-- Tests: Revoked Staff Authorization
-- ---------------------------------------------------------------------------

-- Test 15: Revoked staff role grant immediately stops authorizing
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000005", "role": "authenticated"}';

-- Active staff grant authorizes Eve
select is(
  private.has_role(ARRAY['curriculum_lead'::public.app_role], 'f2100000-0000-0000-0000-000000000001'),
  true,
  'Eve is authorized while role grant is active'
);

-- Reset to superuser to revoke Eve's grant
reset role;
update public.role_grants
set status = 'revoked',
    revoked_by = 'f2000000-0000-0000-0000-000000000001',
    revoked_at = now(),
    revoke_reason = 'Staff rotation'
where id = 'f2500000-0000-0000-0000-000000000001';

-- Under Eve's authenticated session, revoked grant immediately denies authorization
set local role authenticated;
set local request.jwt.claims to '{"sub": "f2000000-0000-0000-0000-000000000005", "role": "authenticated"}';

select is(
  private.has_role(ARRAY['curriculum_lead'::public.app_role], 'f2100000-0000-0000-0000-000000000001'),
  false,
  'Test 15: Revoked role grant immediately stops authorizing subsequent requests'
);

reset role;

select * from finish();

rollback;
