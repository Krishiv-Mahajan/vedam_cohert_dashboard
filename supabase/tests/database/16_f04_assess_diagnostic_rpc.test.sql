-- F04 Integration Test: assess_diagnostic_attempt RPC
-- Verifies atomic assessment, pathway assignment, separation of duties, role checks, and audit logging.

begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('d0000000-0000-0000-0000-000000000001', 'staff_curriculum@vedam.test'),
  ('d0000000-0000-0000-0000-000000000002', 'student_learner@vedam.test'),
  ('d0000000-0000-0000-0000-000000000003', 'dual_role_user@vedam.test'),
  ('d0000000-0000-0000-0000-000000000004', 'requester@vedam.test'),
  ('d0000000-0000-0000-0000-000000000005', 'approver@vedam.test'),
  ('d0000000-0000-0000-0000-000000000006', 'student_draft@vedam.test')
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('d1000000-0000-0000-0000-000000000001', 'DTEST', 'Diagnostic Test Cohort', 999, array[1]::smallint[])
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('d0500000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'd0600000-0000-0000-0000-000000000001',
  'd0500000-0000-0000-0000-000000000001',
  1,
  'approved',
  'd0000000-0000-0000-0000-000000000004',
  'd0000000-0000-0000-0000-000000000005',
  now(),
  now()
) on conflict do nothing;

-- Active curriculum lead grant for staff_curriculum
insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values (
  'd4000000-0000-0000-0000-000000000001',
  'd0000000-0000-0000-0000-000000000001',
  'curriculum_lead',
  'cohort',
  'd1000000-0000-0000-0000-000000000001',
  'Curriculum lead grant',
  'd0000000-0000-0000-0000-000000000004',
  'active',
  'd0000000-0000-0000-0000-000000000005',
  now()
) on conflict do nothing;

-- Active curriculum lead grant for dual_role_user
insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values (
  'd4000000-0000-0000-0000-000000000002',
  'd0000000-0000-0000-0000-000000000003',
  'curriculum_lead',
  'cohort',
  'd1000000-0000-0000-0000-000000000001',
  'Dual role grant',
  'd0000000-0000-0000-0000-000000000004',
  'active',
  'd0000000-0000-0000-0000-000000000005',
  now()
) on conflict do nothing;

-- Accepted applications
insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at
) values (
  'd1500000-0000-0000-0000-000000000001',
  'd0000000-0000-0000-0000-000000000002',
  'd1000000-0000-0000-0000-000000000001',
  1,
  'accepted',
  (select id from public.policy_versions limit 1),
  now(),
  'd0000000-0000-0000-0000-000000000005',
  now()
), (
  'd1500000-0000-0000-0000-000000000002',
  'd0000000-0000-0000-0000-000000000003',
  'd1000000-0000-0000-0000-000000000001',
  1,
  'accepted',
  (select id from public.policy_versions limit 1),
  now(),
  'd0000000-0000-0000-0000-000000000005',
  now()
), (
  'd1500000-0000-0000-0000-000000000003',
  'd0000000-0000-0000-0000-000000000006',
  'd1000000-0000-0000-0000-000000000001',
  1,
  'accepted',
  (select id from public.policy_versions limit 1),
  now(),
  'd0000000-0000-0000-0000-000000000005',
  now()
) on conflict do nothing;

-- Memberships
insert into public.cohort_memberships (
  id, cohort_id, user_id, application_id, academic_year, status
) values (
  'd2000000-0000-0000-0000-000000000001',
  'd1000000-0000-0000-0000-000000000001',
  'd0000000-0000-0000-0000-000000000002',
  'd1500000-0000-0000-0000-000000000001',
  1,
  'active'
), (
  'd2000000-0000-0000-0000-000000000002',
  'd1000000-0000-0000-0000-000000000001',
  'd0000000-0000-0000-0000-000000000003',
  'd1500000-0000-0000-0000-000000000002',
  1,
  'active'
), (
  'd2000000-0000-0000-0000-000000000003',
  'd1000000-0000-0000-0000-000000000001',
  'd0000000-0000-0000-0000-000000000006',
  'd1500000-0000-0000-0000-000000000003',
  1,
  'active'
) on conflict do nothing;

-- Diagnostic attempts
insert into public.diagnostic_attempts (
  id, membership_id, attempt_number, status, git_evidence, code_evidence, submitted_at
) values (
  'd3000000-0000-0000-0000-000000000001',
  'd2000000-0000-0000-0000-000000000001',
  1,
  'submitted',
  'https://github.com/student/git-repo',
  'function test() { return 42; }',
  now()
), (
  'd3000000-0000-0000-0000-000000000002',
  'd2000000-0000-0000-0000-000000000003',
  1,
  'draft',
  'https://github.com/student/git-draft',
  null,
  null
), (
  'd3000000-0000-0000-0000-000000000003',
  'd2000000-0000-0000-0000-000000000002',
  1,
  'submitted',
  'https://github.com/dual/git-repo',
  null,
  now()
) on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Tests
-- ---------------------------------------------------------------------------

-- Test 1: Function exists and is callable
select has_function('public', 'assess_diagnostic_attempt', array['uuid', 'public.readiness_pathway', 'text', 'text', 'text']);

-- Test 2: Unauthenticated caller is rejected
select throws_matching(
  $$ select public.assess_diagnostic_attempt('d3000000-0000-0000-0000-000000000001', 'foundation', 'Test feedback') $$,
  'Authentication required',
  'Test 2: Unauthenticated caller rejected'
);

-- Test 3: Separation of duties prevents learner self-assessment
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'd0000000-0000-0000-0000-000000000003', 'role', 'authenticated')::text,
  true
);

select throws_matching(
  $$ select public.assess_diagnostic_attempt('d3000000-0000-0000-0000-000000000003', 'accelerated', 'Self assessment attempt') $$,
  'Learners cannot assess their own diagnostic',
  'Test 3: Separation of duties prevents learner self-assessment'
);

-- Test 4: Cannot assess draft attempts
select set_config(
  'request.jwt.claims',
  json_build_object('sub', 'd0000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text,
  true
);

select throws_matching(
  $$ select public.assess_diagnostic_attempt('d3000000-0000-0000-0000-000000000002', 'foundation', 'Attempting draft assessment') $$,
  'Only submitted diagnostic attempts can be assessed',
  'Test 4: Draft attempt cannot be assessed'
);

-- Test 5: Short feedback (< 5 chars) is rejected
select throws_matching(
  $$ select public.assess_diagnostic_attempt('d3000000-0000-0000-0000-000000000001', 'foundation', 'bad') $$,
  'Assessment feedback must be at least 5 characters',
  'Test 5: Short feedback rejected'
);

-- Test 6: Authorized curriculum lead successfully assesses submitted attempt
select lives_ok(
  $$ select public.assess_diagnostic_attempt(
       'd3000000-0000-0000-0000-000000000001',
       'accelerated',
       'Strong practical demonstration of Git rebase and unit testing.',
       'No reattempt required.',
       'F04 diagnostic assessment passed: accelerated track'
     ) $$,
  'Test 6: Authorized curriculum lead successfully assesses submitted attempt'
);

-- Test 7: Diagnostic attempt status is updated to assessed with recommended pathway
select results_eq(
  $$ select status, recommended_pathway, assessed_by
     from public.diagnostic_attempts
     where id = 'd3000000-0000-0000-0000-000000000001' $$,
  $$ values ('assessed'::public.diagnostic_status, 'accelerated'::public.readiness_pathway, 'd0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Test 7: Attempt status updated to assessed with recommended pathway'
);

-- Test 8: Pathway assignment row created atomically
select results_eq(
  $$ select pathway, assigned_by, ended_at is null
     from public.pathway_assignments
     where diagnostic_attempt_id = 'd3000000-0000-0000-0000-000000000001' $$,
  $$ values ('accelerated'::public.readiness_pathway, 'd0000000-0000-0000-0000-000000000001'::uuid, true) $$,
  'Test 8: Pathway assignment created atomically with active status'
);

-- Test 9: Cannot re-assess already assessed attempt
select throws_matching(
  $$ select public.assess_diagnostic_attempt('d3000000-0000-0000-0000-000000000001', 'foundation', 'Attempting duplicate assessment') $$,
  'Only submitted diagnostic attempts can be assessed',
  'Test 9: Cannot re-assess already assessed attempt'
);

-- Test 10: Audit logs created for both pathway assignment and diagnostic assessment
select cmp_ok(
  (select count(*)::integer from public.audit_events
   where action in ('learning.pathway.assigned', 'learning.diagnostic.assessed')
     and (
       entity_id = 'd3000000-0000-0000-0000-000000000001'
       or (entity_table = 'pathway_assignments'
           and entity_id in (select id from public.pathway_assignments where diagnostic_attempt_id = 'd3000000-0000-0000-0000-000000000001'))
     )),
  '>=',
  2,
  'Test 10: Both diagnostic and pathway audit logs recorded'
);

rollback;
