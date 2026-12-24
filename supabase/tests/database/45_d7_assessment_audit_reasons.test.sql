-- Regression test for D7 (#230): assessment evidence and evaluator assignment audit events include non-empty reason.

begin;

create extension if not exists pgtap with schema extensions;

select plan(3);

insert into auth.users (id, email) values
  ('d7000000-0000-0000-0000-000000000001', 'd7_lead@vedam.test'),
  ('d7000000-0000-0000-0000-000000000002', 'd7_eval@vedam.test'),
  ('d7000000-0000-0000-0000-000000000003', 'd7_student@vedam.test'),
  ('d7000000-0000-0000-0000-000000000004', 'd7_req@vedam.test')
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, status) values
  ('d7100000-0000-0000-0000-000000000001', 'COHORT-D7', 'D7 Cohort', 996, array[1]::smallint[], 'active')
on conflict do nothing;

insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values
  ('d7300000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000001', 'curriculum_lead', 'global', null, 'D7 lead', 'd7000000-0000-0000-0000-000000000004', 'active', 'd7000000-0000-0000-0000-000000000002', now()),
  ('d7300000-0000-0000-0000-000000000002', 'd7000000-0000-0000-0000-000000000002', 'curriculum_lead', 'global', null, 'D7 eval', 'd7000000-0000-0000-0000-000000000004', 'active', 'd7000000-0000-0000-0000-000000000001', now())
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('d7050000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'd7060000-0000-0000-0000-000000000001',
  'd7050000-0000-0000-0000-000000000001',
  98,
  'approved',
  'd7000000-0000-0000-0000-000000000004',
  'd7000000-0000-0000-0000-000000000001',
  now(),
  now()
) on conflict do nothing;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = 'd7060000-0000-0000-0000-000000000001',
    resolved_by = 'd7000000-0000-0000-0000-000000000001',
    resolved_at = now(),
    resolution_notes = 'D7 test fixture'
where code = 'D07';

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at
) values (
  'd7350000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000003', 'd7100000-0000-0000-0000-000000000001', 1, 'accepted', 'd7060000-0000-0000-0000-000000000001', now(), 'd7000000-0000-0000-0000-000000000001', now()
) on conflict do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('d7400000-0000-0000-0000-000000000001', 'd7100000-0000-0000-0000-000000000001', 'd7000000-0000-0000-0000-000000000003', 'd7350000-0000-0000-0000-000000000001', 1, 'active')
on conflict do nothing;

insert into public.cohort_days (cohort_id, day_number, title, planned_minutes) values
  ('d7100000-0000-0000-0000-000000000001', 10, 'Day 10', 60)
on conflict do nothing;

insert into public.assessment_definitions (
  id, cohort_id, kind, code, day_number, title, rubric, evidence_expectations, status, published_by, published_at
) values (
  'd7500000-0000-0000-0000-000000000001',
  'd7100000-0000-0000-0000-000000000001',
  'milestone',
  'D7-CHECK',
  10,
  'D7 Check',
  '{"criteria":[{"id":"c1","title":"Criterion","description":"Desc"}]}'::jsonb,
  'Submit repo link',
  'published',
  'd7000000-0000-0000-0000-000000000001',
  now()
) on conflict do nothing;

set local role authenticated;
set local "request.jwt.claim.sub" to 'd7000000-0000-0000-0000-000000000003';

select lives_ok(
  $$select public.save_assessment_evidence('d7500000-0000-0000-0000-000000000001', 'd7400000-0000-0000-0000-000000000001', 'submit', 'My evidence', '[]'::jsonb, null)$$,
  'student can submit assessment evidence'
);

set local "request.jwt.claim.sub" to 'd7000000-0000-0000-0000-000000000001';

select lives_ok(
  $$select public.assign_assessment_evaluator(
      (select id from public.assessment_submissions where definition_id = 'd7500000-0000-0000-0000-000000000001' limit 1),
      'd7000000-0000-0000-0000-000000000002'
  )$$,
  'curriculum_lead can assign evaluator'
);

reset role;

select is(
  (select count(*)::int from public.audit_events
   where cohort_id = 'd7100000-0000-0000-0000-000000000001'
     and action in ('assessment.evidence.submitted', 'assessment.evaluator.assigned')
     and reason is not null
     and char_length(trim(reason)) > 0),
  2,
  'assessment.evidence.submitted and assessment.evaluator.assigned both record a non-empty audit reason'
);

select * from finish();

rollback;
