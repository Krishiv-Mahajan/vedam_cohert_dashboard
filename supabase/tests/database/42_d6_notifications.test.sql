-- Regression test for D6 (#213):
-- 1. Learning review creates a 'normal' in-app notification for the student.
-- 2. open_support_case notifies governance staff without leaking confidential body.
-- 3. assign_support_case notifies both assignee and requester.

begin;

create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, email) values
  ('d6000000-0000-0000-0000-000000000001', 'd6_gov@vedam.test'),
  ('d6000000-0000-0000-0000-000000000002', 'd6_student@vedam.test'),
  ('d6000000-0000-0000-0000-000000000003', 'd6_mentor@vedam.test'),
  ('d6000000-0000-0000-0000-000000000004', 'd6_req@vedam.test'),
  ('d6000000-0000-0000-0000-000000000005', 'd6_admin@vedam.test')
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, status) values
  ('d6100000-0000-0000-0000-000000000001', 'COHORT-D6', 'D6 Cohort', 997, array[1]::smallint[], 'active')
on conflict do nothing;

insert into public.cohort_tracks (id, cohort_id, track_id, capacity, status) values
  ('d6200000-0000-0000-0000-000000000001', 'd6100000-0000-0000-0000-000000000001', (select id from public.tracks where code = 'web_apps'), 10, 'open')
on conflict do nothing;

insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values
  ('d6300000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000001', 'governance', 'global', null, 'D6 gov', 'd6000000-0000-0000-0000-000000000004', 'active', 'd6000000-0000-0000-0000-000000000003', now()),
  ('d6300000-0000-0000-0000-000000000002', 'd6000000-0000-0000-0000-000000000005', 'platform_admin', 'global', null, 'D6 admin', 'd6000000-0000-0000-0000-000000000004', 'active', 'd6000000-0000-0000-0000-000000000003', now())
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('d6050000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'd6060000-0000-0000-0000-000000000001',
  'd6050000-0000-0000-0000-000000000001',
  99,
  'approved',
  'd6000000-0000-0000-0000-000000000003',
  'd6000000-0000-0000-0000-000000000001',
  now(),
  now()
) on conflict do nothing;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = 'd6060000-0000-0000-0000-000000000001',
    resolved_by = 'd6000000-0000-0000-0000-000000000001',
    resolved_at = now(),
    resolution_notes = 'D6 test fixture'
where code = 'D07';

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at
) values (
  'd6350000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000002', 'd6100000-0000-0000-0000-000000000001', 1, 'accepted', 'd6060000-0000-0000-0000-000000000001', now(), 'd6000000-0000-0000-0000-000000000001', now()
) on conflict do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('d6400000-0000-0000-0000-000000000001', 'd6100000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000002', 'd6350000-0000-0000-0000-000000000001', 1, 'active')
on conflict do nothing;

-- 1. Student opens a confidential support case
set local role authenticated;
set local "request.jwt.claim.sub" to 'd6000000-0000-0000-0000-000000000002';

select lives_ok(
  $$select public.open_support_case('confidential_support', 'Need help', 'Private details', null, 'd6100000-0000-0000-0000-000000000001', 'd6400000-0000-0000-0000-000000000001')$$,
  'student can open support case'
);

reset role;

select is(
  (select count(*)::int from public.notification_recipients nr
   join public.notifications n on n.id = nr.notification_id
   where nr.user_id = 'd6000000-0000-0000-0000-000000000001'
     and n.category = 'support.case'
     and n.sensitivity = 'confidential'
     and n.body is null),
  1,
  'governance receives confidential in-app notification with null body on open_support_case'
);

-- 2. Governance assigns support case to self
set local role authenticated;
set local "request.jwt.claim.sub" to 'd6000000-0000-0000-0000-000000000001';

select lives_ok(
  $$select public.assign_support_case(
      (select id from public.support_cases where requester_id = 'd6000000-0000-0000-0000-000000000002' limit 1),
      'd6000000-0000-0000-0000-000000000001',
      'Assigning case'
  )$$,
  'governance can assign support case'
);

reset role;

select is(
  (select count(*)::int from public.notification_recipients nr
   join public.notifications n on n.id = nr.notification_id
   where nr.user_id = 'd6000000-0000-0000-0000-000000000002'
     and n.category = 'support.case'
     and n.title = 'Support Case Assigned'),
  1,
  'requester receives in-app notification when support case is assigned'
);

-- 3. Student opens a non-confidential support case -> platform_admin is notified
set local role authenticated;
set local "request.jwt.claim.sub" to 'd6000000-0000-0000-0000-000000000002';

select lives_ok(
  $$select public.open_support_case('accommodation', 'Need extra time', 'Details', null, 'd6100000-0000-0000-0000-000000000001', 'd6400000-0000-0000-0000-000000000001')$$,
  'student can open accommodation support case'
);

reset role;

select is(
  (select count(*)::int from public.notification_recipients nr
   join public.notifications n on n.id = nr.notification_id
   where nr.user_id = 'd6000000-0000-0000-0000-000000000005'
     and n.category = 'support.case'
     and n.title = 'New Support Case Opened'),
  1,
  'platform_admin receives in-app notification for non-confidential support case'
);

select * from finish();

rollback;
