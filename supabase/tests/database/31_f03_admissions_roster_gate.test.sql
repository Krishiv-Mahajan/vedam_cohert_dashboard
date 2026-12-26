begin;

create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (id, email) values
  ('31000000-0000-0000-0000-000000000001', 'listed@example.test'),
  ('31000000-0000-0000-0000-000000000002', 'unlisted@example.test'),
  ('31000000-0000-0000-0000-000000000003', 'roster-admin@example.test');

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('31100000-0000-0000-0000-000000000001', 'RG1', 'Roster test cohort', 991, array[1]::smallint[]),
  ('31100000-0000-0000-0000-000000000002', 'RG2', 'Other test cohort', 992, array[1]::smallint[]);

insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at)
values (
  '31000000-0000-0000-0000-000000000003', 'governance', 'global', 'Roster test',
  '31000000-0000-0000-0000-000000000001', 'active',
  '31000000-0000-0000-0000-000000000002', now()
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"31000000-0000-0000-0000-000000000003","role":"authenticated","email":"roster-admin@example.test"}';
select lives_ok(
  $$ select public.upsert_allowed_student(' Listed@Example.Test ', 1::smallint, '31100000-0000-0000-0000-000000000001') $$,
  'global governance can enroll an applicant using a normalized email'
);

set local request.jwt.claims to '{"sub":"31000000-0000-0000-0000-000000000002","role":"authenticated","email":"unlisted@example.test"}';
select is((select count(*) from public.allowed_students), 0::bigint, 'applicants cannot read another roster entry');
select throws_ok(
  $$ select public.upsert_allowed_student('unlisted@example.test', 1::smallint) $$,
  '42501', null, 'applicants cannot change the roster through the command'
);
select throws_ok(
  $$ insert into public.applications (applicant_id, cohort_id, academic_year)
     values ('31000000-0000-0000-0000-000000000002', '31100000-0000-0000-0000-000000000001', 1) $$,
  '42501', null, 'unlisted applicants cannot create an application'
);

set local request.jwt.claims to '{"sub":"31000000-0000-0000-0000-000000000001","role":"authenticated","email":"Listed@Example.Test"}';
select is((select count(*) from public.allowed_students), 1::bigint, 'the applicant can read their own active entry');
select throws_ok(
  $$ insert into public.applications (applicant_id, cohort_id, academic_year)
     values ('31000000-0000-0000-0000-000000000001', '31100000-0000-0000-0000-000000000002', 1) $$,
  '42501', null, 'a cohort-specific entry does not apply to another cohort'
);
select throws_ok(
  $$ insert into public.applications (applicant_id, cohort_id, academic_year)
     values ('31000000-0000-0000-0000-000000000001', '31100000-0000-0000-0000-000000000001', 2) $$,
  '42501', null, 'a roster entry enforces the assigned academic year'
);
select lives_ok(
  $$ insert into public.applications (applicant_id, cohort_id, academic_year)
     values ('31000000-0000-0000-0000-000000000001', '31100000-0000-0000-0000-000000000001', 1) $$,
  'an active roster match can create a draft'
);

set local request.jwt.claims to '{"sub":"31000000-0000-0000-0000-000000000003","role":"authenticated","email":"roster-admin@example.test"}';
select lives_ok(
  $$ select public.upsert_allowed_student('listed@example.test', 1::smallint, '31100000-0000-0000-0000-000000000001', false) $$,
  'global governance can deactivate a roster entry'
);

set local request.jwt.claims to '{"sub":"31000000-0000-0000-0000-000000000001","role":"authenticated","email":"listed@example.test"}';
select is((select count(*) from public.applications), 1::bigint, 'existing draft remains readable after deactivation');
select throws_ok(
  $$ update public.applications set statement = 'Updated' $$,
  '42501', null, 'deactivated applicants cannot edit the draft'
);

reset role;
select * from finish();
rollback;
