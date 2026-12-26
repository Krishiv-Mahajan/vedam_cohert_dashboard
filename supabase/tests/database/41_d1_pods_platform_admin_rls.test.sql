-- Regression test for D1 (#209): platform_admin can insert, select, and update public.pods under RLS.

begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email) values
  ('d1000000-0000-0000-0000-000000000001', 'd1_admin@vedam.test'),
  ('d1000000-0000-0000-0000-000000000002', 'd1_approver@vedam.test'),
  ('d1000000-0000-0000-0000-000000000003', 'd1_requester@vedam.test')
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, status) values
  ('d1100000-0000-0000-0000-000000000001', 'COHORT-D1', 'D1 Cohort', 998, array[1]::smallint[], 'active'),
  ('d1100000-0000-0000-0000-000000000002', 'COHORT-D1-DRAFT', 'D1 Draft Cohort', 997, array[1]::smallint[], 'draft')
on conflict do nothing;

insert into public.cohort_tracks (id, cohort_id, track_id, capacity, status) values
  ('d1200000-0000-0000-0000-000000000001', 'd1100000-0000-0000-0000-000000000001', (select id from public.tracks where code = 'web_apps'), 10, 'open'),
  ('d1200000-0000-0000-0000-000000000002', 'd1100000-0000-0000-0000-000000000002', (select id from public.tracks where code = 'web_apps'), 10, 'open')
on conflict do nothing;

insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values (
  'd1300000-0000-0000-0000-000000000001',
  'd1000000-0000-0000-0000-000000000001',
  'platform_admin',
  'global',
  null,
  'D1 test platform_admin grant',
  'd1000000-0000-0000-0000-000000000003',
  'active',
  'd1000000-0000-0000-0000-000000000002',
  now()
) on conflict do nothing;

set local role authenticated;
set local "request.jwt.claim.sub" to 'd1000000-0000-0000-0000-000000000001';

select lives_ok(
  $$insert into public.pods (id, cohort_id, cohort_track_id, name, capacity)
    values ('d1400000-0000-0000-0000-000000000001', 'd1100000-0000-0000-0000-000000000001', 'd1200000-0000-0000-0000-000000000001', 'D1 Test Pod', 8)$$,
  'platform_admin can insert a pod under RLS'
);

select is(
  (select name from public.pods where id = 'd1400000-0000-0000-0000-000000000001'),
  'D1 Test Pod',
  'platform_admin can select the newly created pod under RLS'
);

select lives_ok(
  $$update public.pods set name = 'D1 Test Pod Updated' where id = 'd1400000-0000-0000-0000-000000000001'$$,
  'platform_admin can update a pod under RLS'
);

select lives_ok(
  $$insert into public.pods (id, cohort_id, cohort_track_id, name, capacity)
    values ('d1400000-0000-0000-0000-000000000002', 'd1100000-0000-0000-0000-000000000002', 'd1200000-0000-0000-0000-000000000002', 'D1 Draft Cohort Pod', 8)$$,
  'platform_admin can insert a pod in a draft cohort under RLS'
);

select lives_ok(
  $$insert into public.pods (id, cohort_id, cohort_track_id, name, capacity)
    values ('d1400000-0000-0000-0000-000000000003', 'd1100000-0000-0000-0000-000000000001', 'd1200000-0000-0000-0000-000000000001', 'D1 Returning Pod', 8)
    returning id$$,
  'platform_admin can insert ... returning id on public.pods under RLS'
);

select * from finish();

rollback;
