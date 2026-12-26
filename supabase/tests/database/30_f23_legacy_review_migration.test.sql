begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('f2390000-0000-4000-8000-000000000001', 'project-owner@example.test'),
  ('f2390000-0000-4000-8000-000000000002', 'project-peer@example.test'),
  ('f2390000-0000-4000-8000-000000000003', 'project-outsider@example.test');

insert into public.policies (id, key, title) values
  ('f2390000-0000-4000-8000-000000000010', 'f23_migration_test_consent', 'F23 Test Consent');

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('f2390000-0000-4000-8000-000000000011', 'f2390000-0000-4000-8000-000000000010', 1, 'approved', '{}', '{}',
   'f2390000-0000-4000-8000-000000000002', 'f2390000-0000-4000-8000-000000000003', now(), now());

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('f2390000-0000-4000-8000-000000000020', 'F23-MIGRATE', 'Project incubation cohort', 1, array[1]::smallint[]),
  ('f2390000-0000-4000-8000-000000000021', 'F23-MIG-OTHER', 'Other project cohort', 239021, array[1]::smallint[]);

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
  consent_given_at, decided_by, decided_at
) values
  ('f2390000-0000-4000-8000-000000000030', 'f2390000-0000-4000-8000-000000000001', 'f2390000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2390000-0000-4000-8000-000000000011', now(), 'f2390000-0000-4000-8000-000000000003', now()),
  ('f2390000-0000-4000-8000-000000000031', 'f2390000-0000-4000-8000-000000000002', 'f2390000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2390000-0000-4000-8000-000000000011', now(), 'f2390000-0000-4000-8000-000000000003', now()),
  ('f2390000-0000-4000-8000-000000000032', 'f2390000-0000-4000-8000-000000000003', 'f2390000-0000-4000-8000-000000000021',
   1, 'accepted', 'f2390000-0000-4000-8000-000000000011', now(), 'f2390000-0000-4000-8000-000000000002', now());

insert into public.cohort_memberships (cohort_id, user_id, application_id, academic_year, status) values
  ('f2390000-0000-4000-8000-000000000020', 'f2390000-0000-4000-8000-000000000001', 'f2390000-0000-4000-8000-000000000030', 1, 'active'),
  ('f2390000-0000-4000-8000-000000000020', 'f2390000-0000-4000-8000-000000000002', 'f2390000-0000-4000-8000-000000000031', 1, 'active'),
  ('f2390000-0000-4000-8000-000000000021', 'f2390000-0000-4000-8000-000000000003', 'f2390000-0000-4000-8000-000000000032', 1, 'active');

insert into auth.users (id, email)
select ('f2390000-0000-4000-8000-00000000000' || actor)::uuid, 'f23-staff-' || actor || '@example.test'
from generate_series(4, 7) actor;

insert into public.repositories (id, github_repo_id, full_name, html_url, is_archived) values
  ('f2390000-0000-4000-8000-000000000050', 230050, 'example/working-project', 'https://github.com/example/working-project', false),
  ('f2390000-0000-4000-8000-000000000051', 230051, 'example/archived-project', 'https://github.com/example/archived-project', true),
  ('f2390000-0000-4000-8000-000000000052', 230052, 'example/shared-upstream', 'https://github.com/example/shared-upstream', false);

insert into public.role_grants (user_id, role, scope_type, scope_id, status, reason, requested_by, decided_by, decided_at)
values
  ('f2390000-0000-4000-8000-000000000001', 'technical_lead', 'global', null, 'active',
   'Owner conflict fixture', 'f2390000-0000-4000-8000-000000000006', 'f2390000-0000-4000-8000-000000000007', now()),
  ('f2390000-0000-4000-8000-000000000004', 'technical_lead', 'cohort', 'f2390000-0000-4000-8000-000000000020', 'active',
   'Scoped reviewer', 'f2390000-0000-4000-8000-000000000006', 'f2390000-0000-4000-8000-000000000007', now()),
  ('f2390000-0000-4000-8000-000000000005', 'verification_lead', 'repository', 'f2390000-0000-4000-8000-000000000050', 'active',
   'Scoped approver', 'f2390000-0000-4000-8000-000000000006', 'f2390000-0000-4000-8000-000000000007', now()),
  ('f2390000-0000-4000-8000-000000000005', 'verification_lead', 'repository', 'f2390000-0000-4000-8000-000000000052', 'active',
   'Upstream F11 reviewer', 'f2390000-0000-4000-8000-000000000006', 'f2390000-0000-4000-8000-000000000007', now()),
  ('f2390000-0000-4000-8000-000000000006', 'technical_lead', 'cohort', 'f2390000-0000-4000-8000-000000000020', 'active',
   'Out of scope reviewer', 'f2390000-0000-4000-8000-000000000003', 'f2390000-0000-4000-8000-000000000007', now());

insert into public.cohort_calendar_versions (
  cohort_id, version_number, status, start_date, timezone, drafted_by, approved_by, approved_at, change_reason
)
values (
  'f2390000-0000-4000-8000-000000000020', 1, 'approved',
  (now() at time zone 'Asia/Kolkata')::date - 90, 'Asia/Kolkata',
  'f2390000-0000-4000-8000-000000000006', 'f2390000-0000-4000-8000-000000000007', now(), 'Day 91 fixture'
);

insert into public.projects (id, cohort_id, name, route, purpose, license, repository_id,
  working_example_url, contributor_docs_url, created_by)
select ('f2390000-0000-4000-8000-00000000004' || n)::uuid,
  'f2390000-0000-4000-8000-000000000020', 'Migration fixture ' || n, 'builder',
  'Purpose', 'MIT', 'f2390000-0000-4000-8000-000000000050', 'https://example.test/demo',
  'https://example.test/docs','f2390000-0000-4000-8000-000000000001'
from generate_series(0,4) n;

update public.projects set status = 'listed' where name like 'Migration fixture %';
update public.projects set status = 'verification_requested', verification_round = 1
where name like 'Migration fixture %';
update public.projects set verification_round = 0 where id = 'f2390000-0000-4000-8000-000000000044';

-- Recreate rows that predate explicit confirmation. Direct inserts under the
-- fixture owner let us keep the current review trigger and defaults enabled.
set local request.jwt.claims = '{"sub":"f2390000-0000-4000-8000-000000000004","role":"authenticated"}';
insert into public.project_reviews (id,project_id,reviewer_id,decision,notes,verification_round)
select ('f2390000-0000-4000-8000-00000000008' || n)::uuid,
  ('f2390000-0000-4000-8000-00000000004' || n)::uuid,
  'f2390000-0000-4000-8000-000000000004','verify','Original technical recommendation',
  case when n = 4 then 0 else 1 end
from unnest(array[0,1,3,4]) n;
update public.projects set status = 'incubating', listed_at = null where id = 'f2390000-0000-4000-8000-000000000043';

set local request.jwt.claims = '{"sub":"f2390000-0000-4000-8000-000000000006","role":"authenticated"}';
insert into public.project_reviews (project_id,reviewer_id,decision,notes,verification_round,repository_confirmed)
values ('f2390000-0000-4000-8000-000000000041','f2390000-0000-4000-8000-000000000006',
        'verify','Newer explicit confirmation',1,true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"f2390000-0000-4000-8000-000000000004","role":"authenticated"}';
select is((select can_review from public.get_project_review_queue() where id = 'f2390000-0000-4000-8000-000000000040'),
  false,'Legacy recommendation blocks the original reviewer before repair');
set local request.jwt.claims = '{"sub":"f2390000-0000-4000-8000-000000000005","role":"authenticated"}';
select is((select can_verify from public.get_project_review_queue() where id = 'f2390000-0000-4000-8000-000000000040'),
  false,'Legacy recommendation cannot be used for approval before repair');
reset role;
set local request.jwt.claims = '{}';

do $$ begin perform private.reopen_unconfirmed_project_review_rounds(); end $$;

select results_eq(
  $$ select name,status::text,verification_round from public.projects where name like 'Migration fixture %' order by name $$,
  $$ values
    ('Migration fixture 0'::text,'verification_requested'::text,2),
    ('Migration fixture 1'::text,'verification_requested'::text,1),
    ('Migration fixture 2'::text,'verification_requested'::text,1),
    ('Migration fixture 3'::text,'incubating'::text,1),
    ('Migration fixture 4'::text,'verification_requested'::text,1) $$,
  'Repair reopens only pending unconfirmed rounds, including round zero'
);
select results_eq(
  $$ select verification_round,notes,repository_confirmed from public.project_reviews
     where id = 'f2390000-0000-4000-8000-000000000080' $$,
  $$ values (1,'Original technical recommendation'::text,false) $$,
  'The old review is preserved exactly'
);
select results_eq(
  $$ select actor_id, metadata from public.audit_events where action = 'project.verification.round_reopened'
     and entity_id = 'f2390000-0000-4000-8000-000000000040' $$,
  $$ values (null::uuid,'{"previous_round":1,"round":2}'::jsonb) $$,
  'A system audit event records both review rounds'
);

do $$ begin perform private.reopen_unconfirmed_project_review_rounds(); end $$;

select is((select count(*) from public.audit_events where action = 'project.verification.round_reopened'
           and entity_id = 'f2390000-0000-4000-8000-000000000040'),1::bigint,
  'Repeating the repair cannot increment an already reopened round or duplicate the audit');

set local role authenticated;
set local request.jwt.claims = '{"sub":"f2390000-0000-4000-8000-000000000004","role":"authenticated"}';
select is((select can_review from public.get_project_review_queue() where id = 'f2390000-0000-4000-8000-000000000040'),
  true,'The original reviewer can review the fresh round');
select throws_ok(
  $$ select public.review_project('f2390000-0000-4000-8000-000000000040',1,'verify','Old form',true) $$,
  'P2301','Project has changed','A stale reviewer form cannot confirm the superseded round'
);
select lives_ok(
  $$ select public.review_project('f2390000-0000-4000-8000-000000000040',2,'verify','Confirmed association',true) $$,
  'Current recommendation can explicitly confirm the association'
);
select throws_ok(
  $$ select public.approve_project_verification('f2390000-0000-4000-8000-000000000040','Self approval',2) $$,
  'P2305','Independent technical recommendation required','The reviewer still cannot approve their own recommendation'
);

set local request.jwt.claims = '{"sub":"f2390000-0000-4000-8000-000000000005","role":"authenticated"}';
select throws_ok(
  $$ select public.approve_project_verification('f2390000-0000-4000-8000-000000000040','Old approval form',1) $$,
  'P2301','Project has changed','A stale approval form cannot activate eligibility'
);
select is((select can_verify from public.get_project_review_queue() where id = 'f2390000-0000-4000-8000-000000000040'),
  true,'The independent approver can use the new confirmed recommendation');
select lives_ok(
  $$ select public.approve_project_verification('f2390000-0000-4000-8000-000000000040','Independent approval',2) $$,
  'The reopened round can complete the normal verification workflow'
);
select * from finish();
rollback;
