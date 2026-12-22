-- F04 Slice 3 Integration Test: start_diagnostic_reattempt RPC
-- Verifies reattempt eligibility, attempt number incrementing, draft idempotency,
-- active membership enforcement, learner authorization, and audit logging.

begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('e0000000-0000-0000-0000-000000000001', 'student_alice@vedam.test'),
  ('e0000000-0000-0000-0000-000000000002', 'student_bob@vedam.test'),
  ('e0000000-0000-0000-0000-000000000003', 'staff_assessor@vedam.test')
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('e1000000-0000-0000-0000-000000000001', 'ETEST', 'Reattempt Test Cohort', 998, array[1]::smallint[])
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('e0500000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'e0600000-0000-0000-0000-000000000001',
  'e0500000-0000-0000-0000-000000000001',
  1,
  'approved',
  'e0000000-0000-0000-0000-000000000001',
  'e0000000-0000-0000-0000-000000000003',
  now(),
  now()
) on conflict do nothing;

-- Applications
insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at
) values (
  'e1500000-0000-0000-0000-000000000001',
  'e0000000-0000-0000-0000-000000000001',
  'e1000000-0000-0000-0000-000000000001',
  1,
  'accepted',
  (select id from public.policy_versions limit 1),
  now(),
  'e0000000-0000-0000-0000-000000000003',
  now()
), (
  'e1500000-0000-0000-0000-000000000002',
  'e0000000-0000-0000-0000-000000000002',
  'e1000000-0000-0000-0000-000000000001',
  1,
  'accepted',
  (select id from public.policy_versions limit 1),
  now(),
  'e0000000-0000-0000-0000-000000000003',
  now()
) on conflict do nothing;

-- Memberships: Alice is active, Bob is withdrawn
insert into public.cohort_memberships (
  id, cohort_id, user_id, application_id, academic_year, status
) values (
  'e2000000-0000-0000-0000-000000000001',
  'e1000000-0000-0000-0000-000000000001',
  'e0000000-0000-0000-0000-000000000001',
  'e1500000-0000-0000-0000-000000000001',
  1,
  'active'
), (
  'e2000000-0000-0000-0000-000000000002',
  'e1000000-0000-0000-0000-000000000001',
  'e0000000-0000-0000-0000-000000000002',
  'e1500000-0000-0000-0000-000000000002',
  1,
  'withdrawn'
) on conflict do nothing;

-- Diagnostic attempts for Alice: Attempt 1 is assessed
insert into public.diagnostic_attempts (
  id, membership_id, attempt_number, status, git_evidence, code_evidence,
  submitted_at, recommended_pathway, feedback, reattempt_plan, assessed_by, assessed_at
) values (
  'e3000000-0000-0000-0000-000000000001',
  'e2000000-0000-0000-0000-000000000001',
  1,
  'assessed',
  'https://github.com/alice/attempt1',
  'console.log("attempt 1");',
  now() - interval '2 days',
  'foundation',
  'Good start on Git. Needs improved test coverage.',
  'Complete Jest testing module and resubmit with unit tests.',
  'e0000000-0000-0000-0000-000000000003',
  now() - interval '1 day'
) on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Tests
-- ---------------------------------------------------------------------------

-- Test 1: Function exists and is callable
select has_function('public', 'start_diagnostic_reattempt', array['uuid']);

-- Test 2: Unauthenticated caller is rejected
select throws_matching(
  $$ select public.start_diagnostic_reattempt('e2000000-0000-0000-0000-000000000001') $$,
  'Authentication required',
  'Test 2: Unauthenticated caller rejected'
);

-- Test 3: Unauthorized caller (Bob attempting to start reattempt for Alice) is rejected
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'e0000000-0000-0000-0000-000000000002', 'role', 'authenticated')::text,
  true
);

select throws_matching(
  $$ select public.start_diagnostic_reattempt('e2000000-0000-0000-0000-000000000001') $$,
  'Learners can only start reattempts for their own membership',
  'Test 3: Unauthorized learner cannot start reattempt for another member'
);

-- Test 4: Inactive membership (Bob is withdrawn) is rejected
select throws_matching(
  $$ select public.start_diagnostic_reattempt('e2000000-0000-0000-0000-000000000002') $$,
  'Only active or paused members can start diagnostic reattempts',
  'Test 4: Inactive membership cannot start reattempt'
);

-- Test 5: Eligible student Alice successfully starts reattempt #2
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'e0000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text,
  true
);

select lives_ok(
  $$ select public.start_diagnostic_reattempt('e2000000-0000-0000-0000-000000000001') $$,
  'Test 5: Eligible student Alice successfully starts reattempt'
);

-- Test 6: Reattempt attempt #2 created with status 'draft'
select results_eq(
  $$ select attempt_number, status, git_evidence is null, feedback is null
     from public.diagnostic_attempts
     where membership_id = 'e2000000-0000-0000-0000-000000000001' and attempt_number = 2 $$,
  $$ values (2, 'draft'::public.diagnostic_status, true, true) $$,
  'Test 6: Attempt #2 created as fresh draft'
);

-- Test 7: Previous attempt #1 remains unchanged and intact
select results_eq(
  $$ select status, recommended_pathway, feedback
     from public.diagnostic_attempts
     where id = 'e3000000-0000-0000-0000-000000000001' $$,
  $$ values ('assessed'::public.diagnostic_status, 'foundation'::public.readiness_pathway, 'Good start on Git. Needs improved test coverage.') $$,
  'Test 7: Previous assessed attempt #1 remains unchanged'
);

-- Test 8: Idempotency: Calling start_diagnostic_reattempt while draft already exists returns existing draft
select results_eq(
  $$ select (public.start_diagnostic_reattempt('e2000000-0000-0000-0000-000000000001')->>'is_new')::boolean,
            (public.start_diagnostic_reattempt('e2000000-0000-0000-0000-000000000001')->>'attempt_number')::integer $$,
  $$ values (false, 2) $$,
  'Test 8: Repeated calls return existing draft without creating duplicate attempt'
);

-- Test 9: Submitting attempt #2 and trying to start reattempt while submitted is rejected
update public.diagnostic_attempts
set status = 'submitted', submitted_at = now()
where membership_id = 'e2000000-0000-0000-0000-000000000001' and attempt_number = 2;

select throws_matching(
  $$ select public.start_diagnostic_reattempt('e2000000-0000-0000-0000-000000000001') $$,
  'Cannot start a reattempt while previous attempt is under review',
  'Test 9: Cannot start a reattempt while previous attempt is under review'
);

-- Test 10: Audit log recorded for reattempt started
select cmp_ok(
  (select count(*)::integer from public.audit_events
   where action = 'learning.diagnostic.reattempt_started'
     and entity_table = 'diagnostic_attempts'
     and cohort_id = 'e1000000-0000-0000-0000-000000000001'),
  '>=',
  1,
  'Test 10: Audit log recorded for learning.diagnostic.reattempt_started'
);

rollback;
