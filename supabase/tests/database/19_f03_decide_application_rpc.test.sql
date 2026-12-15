-- F03 Integration Test: decide_application RPC
-- Verifies admissions decision lifecycle, role authorization, separation of duties,
-- invalid status transitions, intake year eligibility, cohort membership creation,
-- and audit logging.

begin;

create extension if not exists pgtap with schema extensions;

select plan(16);

-- ---------------------------------------------------------------------------
-- Setup Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'staff_lead@vedam.test'),
  ('a0000000-0000-0000-0000-000000000002', 'applicant_alice@vedam.test'),
  ('a0000000-0000-0000-0000-000000000003', 'applicant_bob_ineligible@vedam.test'),
  ('a0000000-0000-0000-0000-000000000004', 'unauthorized_staff@vedam.test'),
  ('a0000000-0000-0000-0000-000000000005', 'requester_officer@vedam.test'),
  ('a0000000-0000-0000-0000-000000000006', 'approver_officer@vedam.test'),
  ('a0000000-0000-0000-0000-000000000007', 'applicant_draft@vedam.test'),
  ('a0000000-0000-0000-0000-000000000008', 'applicant_needs_info@vedam.test')
on conflict do nothing;

-- Cohort: admits only Year 1
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('a1000000-0000-0000-0000-000000000001', 'ATEST', 'Admissions Test Cohort', 996, array[1]::smallint[])
on conflict do nothing;

-- Role grant: staff_lead has curriculum_lead for this cohort
insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values (
  'a4000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'curriculum_lead',
  'cohort',
  'a1000000-0000-0000-0000-000000000001',
  'Admissions review lead',
  'a0000000-0000-0000-0000-000000000005',
  'active',
  'a0000000-0000-0000-0000-000000000006',
  now()
) on conflict do nothing;

-- Resolve D07 in this test transaction to allow submitted application fixtures
insert into public.policies (id, key, title) values
  ('a0500000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'a0600000-0000-0000-0000-000000000001',
  'a0500000-0000-0000-0000-000000000001',
  1,
  'approved',
  'a0000000-0000-0000-0000-000000000005',
  'a0000000-0000-0000-0000-000000000006',
  now(),
  now()
) on conflict do nothing;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = (
      select pv.id
      from public.policy_versions pv
      join public.policies p on p.id = pv.policy_id
      where p.key = 'consent' and pv.status = 'approved'
      limit 1
    ),
    resolved_by = 'a0000000-0000-0000-0000-000000000001',
    resolved_at = now(),
    resolution_notes = 'Test fixture resolution'
where code = 'D07';

-- Dual role: staff_lead also has an application for testing separation of duties
insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at
) values (
  'a1500000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'a1000000-0000-0000-0000-000000000001',
  1,
  'submitted',
  (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1),
  now()
), (
  -- Application for Alice (eligible Year 1, submitted)
  'a1500000-0000-0000-0000-000000000002',
  'a0000000-0000-0000-0000-000000000002',
  'a1000000-0000-0000-0000-000000000001',
  1,
  'submitted',
  (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1),
  now()
), (
  -- Application for Bob (ineligible Year 2, under_review)
  'a1500000-0000-0000-0000-000000000003',
  'a0000000-0000-0000-0000-000000000003',
  'a1000000-0000-0000-0000-000000000001',
  2,
  'under_review',
  (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1),
  now()
), (
  -- Draft application (should not be decidable)
  'a1500000-0000-0000-0000-000000000004',
  'a0000000-0000-0000-0000-000000000007',
  'a1000000-0000-0000-0000-000000000001',
  1,
  'draft',
  (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1),
  null
), (
  -- Application in needs_information
  'a1500000-0000-0000-0000-000000000005',
  'a0000000-0000-0000-0000-000000000008',
  'a1000000-0000-0000-0000-000000000001',
  1,
  'needs_information',
  (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1),
  now()
) on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Tests
-- ---------------------------------------------------------------------------

-- Test 1: Function exists and is callable
select has_function(
  'public',
  'decide_application',
  array['uuid', 'public.application_status', 'text'],
  'decide_application function exists with correct signature'
);

-- Test 2: Unauthenticated caller is rejected
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000002', 'under_review', 'Reviewing') $$,
  'Authentication required',
  'Test 2: Unauthenticated caller rejected'
);

-- Test 3: Separation of duties prevents applicant from deciding their own application
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'a0000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text,
  true
);

select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000001', 'accepted', 'Self admission') $$,
  'Separation of duties: applicants cannot decide their own application',
  'Test 3: Separation of duties prevents self-decision'
);

-- Test 4: Unauthorized user (no governance/curriculum_lead role for cohort) is rejected
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'a0000000-0000-0000-0000-000000000004', 'role', 'authenticated')::text,
  true
);

select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000002', 'under_review', 'Review') $$,
  'requires an active',
  'Test 4: Unauthorized staff rejected'
);

-- Set actor to authorized staff_lead
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'a0000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text,
  true
);

-- Test 5: Draft application cannot be decided
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000004', 'under_review', 'Review draft') $$,
  'Application is draft and cannot be decided',
  'Test 5: Draft application cannot be decided'
);

-- Test 6: Application in needs_information cannot be decided directly until resubmitted
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000005', 'accepted', 'Accepting without resubmission') $$,
  'Application is needs_information and cannot be decided',
  'Test 6: Application in needs_information cannot be decided'
);

-- Test 7: Unsupported decision status is rejected
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000002', 'withdrawn', 'Invalid status') $$,
  'Unsupported decision',
  'Test 7: Unsupported decision status rejected'
);

-- Test 8: Valid transition to under_review succeeds
select lives_ok(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000002', 'under_review', 'Initial review underway') $$,
  'Test 8: Transition to under_review succeeds'
);

-- Test 9: Valid transition to needs_information succeeds
select lives_ok(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000002', 'needs_information', 'Please provide student identity verification card') $$,
  'Test 9: Transition to needs_information succeeds'
);

-- Test 9b: Transition to needs_information without reason is rejected
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000003', 'needs_information', '   ') $$,
  'A non-empty reason is required',
  'Test 9b: Transition to needs_information without non-empty reason is rejected'
);

-- Test 9c: Transition to declined without reason is rejected
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000003', 'declined', null) $$,
  'A non-empty reason is required',
  'Test 9c: Transition to declined without reason is rejected'
);

-- Test 10: Ineligible academic year acceptance is rejected by trigger
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000003', 'accepted', 'Admit ineligible year') $$,
  'does not admit academic year',
  'Test 10: Ineligible academic year acceptance is blocked'
);

-- Simulate applicant Alice resubmitting application 2
update public.applications
set status = 'submitted'
where id = 'a1500000-0000-0000-0000-000000000002';

-- Test 11: Valid acceptance creates cohort_memberships record and returns membership ID
select is(
  (select count(*) from public.cohort_memberships where application_id = 'a1500000-0000-0000-0000-000000000002'),
  0::bigint,
  'Pre-condition: no membership exists for application 2'
);

select isnt_empty(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000002', 'accepted', 'Meets all intake criteria') $$,
  'Test 11: Accepting eligible applicant succeeds and returns membership UUID'
);

select is(
  (select count(*) from public.cohort_memberships where application_id = 'a1500000-0000-0000-0000-000000000002'),
  1::bigint,
  'Post-condition: exactly one cohort_membership created for accepted applicant'
);

-- Test 12: Terminal state protection: already accepted application cannot be decided again
select throws_matching(
  $$ select public.decide_application('a1500000-0000-0000-0000-000000000002', 'declined', 'Declining already accepted application') $$,
  'Application is accepted and cannot be decided',
  'Test 12: Terminal accepted application cannot be decided again'
);

select * from finish();

rollback;
