begin;
select plan(6);

insert into auth.users (id, email) values
  ('fa000000-0000-4000-8000-000000000001', 'recognition-drafter@test.local'),
  ('fa000000-0000-4000-8000-000000000002', 'recognition-approver@test.local');

insert into public.recognition_periods
  (name, audience, starts_at, ends_at, status, drafted_by, approved_by, published_by, published_at)
values
  ('Visible public period', 'public', now() - interval '1 day', now(), 'published',
   'fa000000-0000-4000-8000-000000000001', 'fa000000-0000-4000-8000-000000000002',
   'fa000000-0000-4000-8000-000000000002', now()),
  ('Private cohort period', 'cohort', now() - interval '1 day', now(), 'published',
   'fa000000-0000-4000-8000-000000000001', 'fa000000-0000-4000-8000-000000000002',
   'fa000000-0000-4000-8000-000000000002', now()),
  ('Draft public period', 'public', now() - interval '1 day', now(), 'draft',
   'fa000000-0000-4000-8000-000000000001', null, null, null);

set local role anon;
select lives_ok(
  $$select id, name, status, audience, starts_at, ends_at from public.recognition_periods$$,
  'Anonymous visitors can read the fields used by the public page'
);
select is(
  (select count(*) from public.recognition_periods where name = 'Visible public period'),
  1::bigint, 'Published public period is visible'
);
select is(
  (select count(*) from public.recognition_periods where name in ('Private cohort period', 'Draft public period')),
  0::bigint, 'Internal and unpublished periods remain hidden'
);
select throws_ok(
  $$select drafted_by from public.recognition_periods$$,
  '42501', 'permission denied for table recognition_periods',
  'Publication actor IDs remain private'
);
select throws_ok(
  $$select policy_version_id from public.recognition_periods$$,
  '42501', 'permission denied for table recognition_periods',
  'Internal policy references remain private'
);
select throws_ok(
  $$update public.recognition_periods set name = 'Changed'$$,
  '42501', 'permission denied for table recognition_periods',
  'Anonymous visitors cannot modify recognition periods'
);
reset role;
select * from finish();
rollback;
