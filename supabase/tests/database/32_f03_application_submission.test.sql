begin;

create extension if not exists pgtap with schema extensions;

select plan(26);

insert into auth.users (id, email) values
  ('32000000-0000-0000-0000-000000000001', 'applicant@example.test'),
  ('32000000-0000-0000-0000-000000000002', 'drafter@example.test'),
  ('32000000-0000-0000-0000-000000000003', 'approver@example.test'),
  ('32000000-0000-0000-0000-000000000004', 'unlisted@example.test');

insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at)
values (
  '32000000-0000-0000-0000-000000000003', 'governance', 'global', 'Synthetic policy approver',
  '32000000-0000-0000-0000-000000000002', 'active',
  '32000000-0000-0000-0000-000000000001', now()
);

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, status)
values ('32100000-0000-0000-0000-000000000001', 'SUBMIT', 'Synthetic intake', 990, array[1]::smallint[], 'scheduled');

insert into public.allowed_students (email, academic_year, cohort_id)
values ('applicant@example.test', 1, '32100000-0000-0000-0000-000000000001');

insert into public.applications (id, applicant_id, cohort_id, academic_year, institution_name, updated_at)
values
  ('32200000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001',
   '32100000-0000-0000-0000-000000000001', 1, 'Synthetic College', now()),
  ('32200000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000004',
   '32100000-0000-0000-0000-000000000001', 1, 'Synthetic College', now());

insert into public.policies (id, key, title)
values ('32300000-0000-0000-0000-000000000001', 'consent', 'Synthetic consent');

insert into public.policy_versions (id, policy_id, version_number, public_summary, drafted_by)
values
  ('32400000-0000-0000-0000-000000000001', '32300000-0000-0000-0000-000000000001', 1,
   'Synthetic consent terms for local tests.', '32000000-0000-0000-0000-000000000002'),
  ('32400000-0000-0000-0000-000000000002', '32300000-0000-0000-0000-000000000001', 2,
   'Future synthetic consent terms for local tests.', '32000000-0000-0000-0000-000000000002');

select is(
  (select value from public.system_settings where key = 'features.application_submission'),
  '{"enabled": false}'::jsonb,
  'the migration leaves submissions disabled'
);

update public.system_settings set value = '{"enabled": true}'
where key = 'features.application_submission';

set local role authenticated;
set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000001","role":"authenticated","email":"applicant@example.test"}';

select is_empty(
  $$ select * from public.get_application_submission_consent() $$,
  'no terms are offered while D07 is open'
);
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now(), true) $$,
  '55000', 'Application submission is currently closed', 'D07 is required even with the rollout switch on'
);

set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000003","role":"authenticated","email":"approver@example.test"}';
select lives_ok(
  $$ select public.approve_policy_version('32400000-0000-0000-0000-000000000001', now(), array['D07']) $$,
  'the authorized synthetic approver resolves D07 through the policy command'
);
select lives_ok(
  $$ select public.approve_policy_version('32400000-0000-0000-0000-000000000002', now() + interval '1 day') $$,
  'a next version can be approved for a later effective date'
);

reset role;
update public.system_settings set value = '{"enabled": false}'
where key = 'features.application_submission';

set local role authenticated;
set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000001","role":"authenticated","email":"applicant@example.test"}';

select is_empty(
  $$ select * from public.get_application_submission_consent() $$,
  'approved consent terms stay unavailable while rollout is off'
);
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now(), true) $$,
  '55000', 'Application submission is currently closed', 'D07 approval does not turn on submissions'
);
select throws_ok(
  $$ update public.applications set status = 'submitted'
     where id = '32200000-0000-0000-0000-000000000001' $$,
  '42501', 'Use the application submission command', 'direct applicant updates cannot submit'
);

reset role;
update public.system_settings set value = '{"enabled": true}'
where key = 'features.application_submission';

set local role authenticated;
set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000001","role":"authenticated","email":"applicant@example.test"}';

select results_eq(
  $$ select policy_version_id, version_number, public_summary from public.get_application_submission_consent() $$,
  $$ values ('32400000-0000-0000-0000-000000000001'::uuid, 1, 'Synthetic consent terms for local tests.'::text) $$,
  'show the effective terms through the superseded version’s effective end'
);
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now(), false) $$,
  '22023', 'Consent acknowledgement is required', 'submission requires explicit consent'
);
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000002', now(), true) $$,
  '55000', 'Consent policy changed. Refresh and review the current terms.', 'a future or mismatched consent version is rejected'
);
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now() - interval '1 second', true) $$,
  '55000', 'Application changed. Refresh and review your saved draft.', 'a stale draft cannot be submitted'
);
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000002', '32400000-0000-0000-0000-000000000001', now(), true) $$,
  '42501', 'Application is unavailable', 'applicants cannot submit another person’s draft'
);
select throws_ok(
  $$ update public.applications set consent_given_at = now()
     where id = '32200000-0000-0000-0000-000000000001' $$,
  '42501', 'Consent is recorded by the submission command', 'applicants cannot write consent metadata directly'
);

set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000004","role":"authenticated","email":"unlisted@example.test"}';
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000002', '32400000-0000-0000-0000-000000000001', now(), true) $$,
  '42501', 'Application is ineligible for this cohort', 'a pre-existing draft still requires an active roster match'
);

set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000001","role":"authenticated","email":"applicant@example.test"}';
select is(
  public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now(), true),
  '32200000-0000-0000-0000-000000000001'::uuid, 'submit the saved draft with explicit consent'
);
select results_eq(
  $$ select status, consent_policy_version_id, consent_given_at, submitted_at from public.applications
     where id = '32200000-0000-0000-0000-000000000001' $$,
  $$ values ('submitted'::public.application_status, '32400000-0000-0000-0000-000000000001'::uuid, now(), now()) $$,
  'record the status, acknowledged version and server timestamps together'
);
select lives_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now() - interval '1 second', true) $$,
  'a retry returns the original submission even with its old draft timestamp'
);
select is(
  (select count(*) from public.application_status_events
   where application_id = '32200000-0000-0000-0000-000000000001' and to_status = 'submitted'),
  1::bigint, 'submission writes one status event across retries'
);

set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000003","role":"authenticated","email":"approver@example.test"}';
select lives_ok(
  $$ select public.decide_application('32200000-0000-0000-0000-000000000001', 'needs_information', 'Please clarify the institution.') $$,
  'staff can return a submitted application for more information'
);

set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000001","role":"authenticated","email":"applicant@example.test"}';
select lives_ok(
  $$ update public.applications set institution_name = null
     where id = '32200000-0000-0000-0000-000000000001' $$,
  'the applicant can edit a returned draft without changing its status'
);
select throws_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now(), true) $$,
  '22023', 'Institution name is required', 'institution details are required before resubmission'
);
update public.applications set institution_name = 'Updated Synthetic College'
where id = '32200000-0000-0000-0000-000000000001';
select lives_ok(
  $$ select public.submit_application('32200000-0000-0000-0000-000000000001', '32400000-0000-0000-0000-000000000001', now(), true) $$,
  'the applicant can resubmit after updating the returned application'
);

set local request.jwt.claims to '{"sub":"32000000-0000-0000-0000-000000000003","role":"authenticated","email":"approver@example.test"}';
select lives_ok(
  $$ select public.decide_application('32200000-0000-0000-0000-000000000001', 'accepted', 'Synthetic approval') $$,
  'the admissions decision accepts a submitted application'
);
reset role;
select is(
  (select count(*) from public.cohort_memberships
   where application_id = '32200000-0000-0000-0000-000000000001'
     and user_id = '32000000-0000-0000-0000-000000000001'
     and cohort_id = '32100000-0000-0000-0000-000000000001'),
  1::bigint, 'acceptance creates membership in the correct cohort'
);

select is(
  (select count(*) from public.audit_events
   where action = 'admission.application.submitted'
     and entity_id = '32200000-0000-0000-0000-000000000001'
     and actor_id = '32000000-0000-0000-0000-000000000001'
     and policy_version_id = '32400000-0000-0000-0000-000000000001'
     and (metadata ->> 'consent_given_at')::timestamptz = now()),
  2::bigint, 'each submission preserves its consent independently and retries create no duplicate audit event'
);

select * from finish();
rollback;
