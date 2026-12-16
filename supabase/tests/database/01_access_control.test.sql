-- Access control, RLS scoping and launch-decision blocks.
begin;

create extension if not exists pgtap with schema extensions;

select plan(24);

-- ---------------------------------------------------------------------------
-- Fixtures (created as the migration owner, bypassing RLS)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'cur1@test.local'),
  ('00000000-0000-0000-0000-0000000000a5', 'mentor1@test.local'),
  ('00000000-0000-0000-0000-0000000000a6', 'mentor2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'applicant@test.local');

insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'platform_admin', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now());

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent');
insert into public.policy_versions (id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now());

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[]);

insert into public.cohort_tracks (id, cohort_id, track_id, status)
select '21000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', id, 'open'
from public.tracks where code = 'web_apps';

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
                                 consent_given_at, decided_by, decided_at) values
  ('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-000000000001',
   2, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now());

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 2);

insert into public.track_placements (membership_id, cohort_id, cohort_track_id, decision_reason, decided_by) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '21000000-0000-0000-0000-000000000001', 'trial evidence', '00000000-0000-0000-0000-0000000000a4'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '21000000-0000-0000-0000-000000000001', 'trial evidence', '00000000-0000-0000-0000-0000000000a4');

insert into public.pods (id, cohort_id, cohort_track_id, name, status) values
  ('24000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '21000000-0000-0000-0000-000000000001', 'Pod A', 'active'),
  ('24000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '21000000-0000-0000-0000-000000000001', 'Pod B', 'active');

insert into public.pod_memberships (pod_id, membership_id, cohort_id, assignment_reason, assigned_by) values
  ('24000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', 'mixed-year pod', '00000000-0000-0000-0000-0000000000a4'),
  ('24000000-0000-0000-0000-000000000002', '23000000-0000-0000-0000-000000000002',
   '20000000-0000-0000-0000-000000000001', 'mixed-year pod', '00000000-0000-0000-0000-0000000000a4');

insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000000a5', 'mentor', 'pod', '24000000-0000-0000-0000-000000000001', 'pod A mentor',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000a6', 'mentor', 'pod', '24000000-0000-0000-0000-000000000002', 'pod B mentor',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now());

-- ---------------------------------------------------------------------------
-- Deny-by-default privileges
-- ---------------------------------------------------------------------------

select is(
  (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity),
  0::bigint,
  'every public table has RLS enabled'
);

select ok(
  not has_table_privilege('anon', 'public.vc_transactions', 'select')
  and not has_table_privilege('anon', 'public.wallets', 'select')
  and not has_table_privilege('anon', 'public.support_case_details', 'select'),
  'anonymous visitors have no access to wallets or support cases'
);

select ok(
  not has_table_privilege('authenticated', 'public.audit_events', 'truncate'),
  'API roles cannot TRUNCATE (which would bypass RLS)'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')),
  array['recognition_leaderboard'],
  'anonymous visitors can execute only the public leaderboard function'
);

-- ---------------------------------------------------------------------------
-- Scoped grants and separation of duties
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';

select lives_ok(
  $$ select public.request_role_grant('00000000-0000-0000-0000-0000000000a4', 'curriculum_lead', 'cohort',
       '20000000-0000-0000-0000-000000000001', 'cohort 01 curriculum lead') $$,
  'platform admin can request a grant'
);

select throws_ok(
  $$ select public.decide_role_grant(
       (select id from public.role_grants where user_id = '00000000-0000-0000-0000-0000000000a4' and status = 'pending_approval'),
       true, 'approve') $$,
  '42501', null,
  'platform admin cannot approve grants (no implicit authority)'
);

select throws_ok(
  $$ select public.approve_policy_version('11000000-0000-0000-0000-000000000001', now()) $$,
  '42501', null,
  'platform admin cannot approve policies'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select lives_ok(
  $$ select public.decide_role_grant(
       (select id from public.role_grants where user_id = '00000000-0000-0000-0000-0000000000a4' and status = 'pending_approval'),
       true, 'independent approval') $$,
  'an independent governance member approves the grant'
);

select lives_ok(
  $$ select public.request_role_grant('00000000-0000-0000-0000-0000000000a5', 'scorer', 'global', null, 'scorer pool') $$,
  'governance can request a grant'
);

select throws_ok(
  $$ select public.decide_role_grant(
       (select id from public.role_grants where user_id = '00000000-0000-0000-0000-0000000000a5'
          and role = 'scorer' and status = 'pending_approval'),
       true, 'self-approve') $$,
  '42501', null,
  'the requester cannot approve the grant they requested'
);

reset role;

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at)
     values ('00000000-0000-0000-0000-0000000000a4', 'finance_lead', 'global', 'x',
             '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a4', now()) $$,
  '23514', null,
  'a grantee can never be the approver of their own grant'
);

-- ---------------------------------------------------------------------------
-- Mentor and student visibility
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select results_eq(
  $$ select user_id from public.cohort_memberships $$,
  $$ values ('00000000-0000-0000-0000-0000000000b1'::uuid) $$,
  'a mentor sees only learners in their assigned pod'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select results_eq(
  $$ select user_id from public.cohort_memberships $$,
  $$ values ('00000000-0000-0000-0000-0000000000b1'::uuid) $$,
  'a student cannot see members of another pod'
);

select is(
  (select count(*) from public.role_grants),
  0::bigint,
  'a student cannot read staff grants'
);

-- ---------------------------------------------------------------------------
-- Support cases
-- ---------------------------------------------------------------------------

insert into public.support_cases (id, requester_id, cohort_id, membership_id, kind) values
  ('25000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1',
   '20000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001', 'confidential_support'),
  ('25000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b1',
   '20000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001', 'technical_help');
insert into public.support_case_details (case_id, summary, description) values
  ('25000000-0000-0000-0000-000000000001', 'Private matter', 'Sensitive details'),
  ('25000000-0000-0000-0000-000000000002', 'Docker will not start', 'Error output');

select is(
  (select count(*) from public.support_case_details),
  2::bigint,
  'the requester reads their own case content'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select results_eq(
  $$ select case_id from public.support_case_details $$,
  $$ values ('25000000-0000-0000-0000-000000000002'::uuid) $$,
  'the pod mentor sees technical help but not the confidential case'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select is(
  (select count(*) from public.support_cases where id = '25000000-0000-0000-0000-000000000001'),
  1::bigint,
  'governance can see that a confidential case exists in order to route it'
);

select is(
  (select count(*) from public.support_case_details where case_id = '25000000-0000-0000-0000-000000000001'),
  0::bigint,
  'governance cannot read confidential case content without case responsibility'
);

select lives_ok(
  $$ select public.assign_support_case('25000000-0000-0000-0000-000000000001',
       '00000000-0000-0000-0000-0000000000a6', 'welfare owner') $$,
  'governance assigns an explicit case owner'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';

select is(
  (select count(*) from public.support_case_details where case_id = '25000000-0000-0000-0000-000000000001'),
  1::bigint,
  'the assigned case owner reads the confidential content'
);

reset role;

-- ---------------------------------------------------------------------------
-- History and decision blocks
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.track_placements (membership_id, cohort_id, cohort_track_id, decision_reason, decided_by)
     values ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
             '21000000-0000-0000-0000-000000000001', 'duplicate', '00000000-0000-0000-0000-0000000000a4') $$,
  '23505', null,
  'a membership has exactly one active primary track'
);

select throws_like(
  $$ update public.cohorts set status = 'scheduled' where id = '20000000-0000-0000-0000-000000000001' $$,
  '%D03%',
  'calendar launch is blocked until decision D03 is resolved'
);

select throws_ok(
  $$ insert into public.cohorts (code, name, intake_number, eligible_academic_years)
     values ('C02', 'Cohort 02', 2, array[1, 2]::smallint[]) $$,
  '23514', null,
  'later intakes admit first-years only'
);

insert into public.allowed_students (email, academic_year)
values ('applicant@test.local', 1);

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated", "email": "applicant@test.local"}';

insert into public.applications (id, applicant_id, cohort_id, academic_year, consent_policy_version_id, consent_given_at)
values ('22000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000b3',
        '20000000-0000-0000-0000-000000000001', 1, '11000000-0000-0000-0000-000000000001', now());

select throws_like(
  $$ update public.applications set status = 'submitted' where id = '22000000-0000-0000-0000-000000000003' $$,
  '%D07%',
  'pilot data collection is blocked until consent and retention (D07) are approved'
);

reset role;

select * from finish();
rollback;
