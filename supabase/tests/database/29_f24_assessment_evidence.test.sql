begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('f2400000-0000-4000-8000-000000000001', 'assessment-learner@example.test'),
  ('f2400000-0000-4000-8000-000000000002', 'assessment-peer@example.test'),
  ('f2400000-0000-4000-8000-000000000003', 'assessment-outsider@example.test');

insert into public.policies (id, key, title) values
  ('f2400000-0000-4000-8000-000000000010', 'f24_test_consent', 'F24 Test Consent');

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('f2400000-0000-4000-8000-000000000011', 'f2400000-0000-4000-8000-000000000010', 1, 'approved', '{}', '{}',
   'f2400000-0000-4000-8000-000000000002', 'f2400000-0000-4000-8000-000000000003', now(), now());

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('f2400000-0000-4000-8000-000000000020', 'F24-TEST', 'Project incubation cohort', 1, array[1]::smallint[]),
  ('f2400000-0000-4000-8000-000000000021', 'F24-OTHER', 'Other project cohort', 240021, array[1]::smallint[]);

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
  consent_given_at, decided_by, decided_at
) values
  ('f2400000-0000-4000-8000-000000000030', 'f2400000-0000-4000-8000-000000000001', 'f2400000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2400000-0000-4000-8000-000000000011', now(), 'f2400000-0000-4000-8000-000000000003', now()),
  ('f2400000-0000-4000-8000-000000000031', 'f2400000-0000-4000-8000-000000000002', 'f2400000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2400000-0000-4000-8000-000000000011', now(), 'f2400000-0000-4000-8000-000000000003', now()),
  ('f2400000-0000-4000-8000-000000000032', 'f2400000-0000-4000-8000-000000000003', 'f2400000-0000-4000-8000-000000000021',
   1, 'accepted', 'f2400000-0000-4000-8000-000000000011', now(), 'f2400000-0000-4000-8000-000000000002', now());

insert into public.cohort_memberships (cohort_id, user_id, application_id, academic_year, status) values
  ('f2400000-0000-4000-8000-000000000020', 'f2400000-0000-4000-8000-000000000001', 'f2400000-0000-4000-8000-000000000030', 1, 'active'),
  ('f2400000-0000-4000-8000-000000000020', 'f2400000-0000-4000-8000-000000000002', 'f2400000-0000-4000-8000-000000000031', 1, 'active'),
  ('f2400000-0000-4000-8000-000000000021', 'f2400000-0000-4000-8000-000000000003', 'f2400000-0000-4000-8000-000000000032', 1, 'active');

insert into auth.users (id,email) values ('f2400000-0000-4000-8000-000000000004','assessment-lead@example.test');
insert into public.role_grants (user_id,role,scope_type,scope_id,status,reason,requested_by,decided_by,decided_at)
values ('f2400000-0000-4000-8000-000000000004','curriculum_lead','cohort',
        'f2400000-0000-4000-8000-000000000020','active','F24 fixture',
        'f2400000-0000-4000-8000-000000000001','f2400000-0000-4000-8000-000000000002',now());
insert into auth.users (id,email) values ('f2400000-0000-4000-8000-000000000005','assessment-evaluator@example.test');
insert into public.role_grants (user_id,role,scope_type,scope_id,status,reason,requested_by,decided_by,decided_at)
values ('f2400000-0000-4000-8000-000000000005','technical_lead','cohort',
        'f2400000-0000-4000-8000-000000000020','active','F24 evaluator fixture',
        'f2400000-0000-4000-8000-000000000001','f2400000-0000-4000-8000-000000000002',now());
insert into public.cohort_days (cohort_id,day_number,planned_minutes)
select 'f2400000-0000-4000-8000-000000000020', day, 60 from unnest(array[7,35,84,126,175,179,180]) day;

create temp table assessment_wallet_counts as
select (select count(*) from public.vc_transactions) as vc, (select count(*) from public.xp_transactions) as xp;

create function pg_temp.assessment_actor(p_number integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('role','authenticated','sub','f2400000-0000-4000-8000-00000000000' || p_number)::text,true);
end;
$$;
create function pg_temp.assessment_definition() returns uuid language sql immutable as $$
  select 'f2400000-0000-4000-8000-000000000040'::uuid;
$$;
create function pg_temp.learner_membership() returns uuid language sql stable as $$
  select id from public.cohort_memberships where user_id = 'f2400000-0000-4000-8000-000000000001'
    and cohort_id = 'f2400000-0000-4000-8000-000000000020';
$$;
create function pg_temp.save_rubric(p_cohort uuid, p_day integer, p_kind public.assessment_kind, p_publish boolean)
returns uuid language sql as $$
  select public.save_assessment_definition(pg_temp.assessment_definition(),p_cohort,'m07',p_kind,p_day,
    'Milestone evidence','{"criteria":["Explain the implementation"]}','Provide your evidence',
    (select updated_at from public.assessment_definitions where id = pg_temp.assessment_definition()),p_publish);
$$;
grant execute on function pg_temp.assessment_actor(integer), pg_temp.assessment_definition(),
  pg_temp.learner_membership(), pg_temp.save_rubric(uuid,integer,public.assessment_kind,boolean) to authenticated;

set local role authenticated;
do $$ begin perform pg_temp.assessment_actor(1); end $$;

select throws_ok(
  $$ select pg_temp.save_rubric('f2400000-0000-4000-8000-000000000020',7,'milestone',true) $$,
  '42501', 'Assessment definition unavailable', 'A learner cannot publish a rubric'
);

do $$ begin perform pg_temp.assessment_actor(4); end $$;
select throws_ok(
  $$ select pg_temp.save_rubric('f2400000-0000-4000-8000-000000000021',7,'milestone',true) $$,
  '42501','Assessment definition unavailable','Scoped curriculum staff cannot write other cohorts'
);
select throws_ok(
  $$ select pg_temp.save_rubric('f2400000-0000-4000-8000-000000000020',8,'milestone',true) $$,
  'P2402','Assessment day is unavailable in the cohort schedule','Publishing uses a real cohort schedule day'
);
select throws_ok(
  $$ select pg_temp.save_rubric('f2400000-0000-4000-8000-000000000020',175,'technical_defense',true) $$,
  '22023','Invalid assessment definition','Technical defense is pinned to the agreed Day 179'
);
select throws_ok(
  $$ select pg_temp.save_rubric('f2400000-0000-4000-8000-000000000020',179,'technical_defense',true) $$,
  'P2403','Final rubrics need individual explanation and failure evidence','Final rubrics must request required defense evidence'
);
select lives_ok(
  $$ select pg_temp.save_rubric('f2400000-0000-4000-8000-000000000020',7,'milestone',false) $$,
  'Scoped staff can draft a scheduled rubric'
);

do $$ begin perform pg_temp.assessment_actor(1); end $$;
select is((select count(*) from public.assessment_definitions where id=pg_temp.assessment_definition()),0::bigint,
  'A cohort learner cannot read a draft rubric');
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),'submit','Draft rubric evidence') $$,
  '42501','Assessment unavailable','Draft definitions cannot collect evidence'
);

do $$ begin perform pg_temp.assessment_actor(4); end $$;
select lives_ok(
  $$ select pg_temp.save_rubric('f2400000-0000-4000-8000-000000000020',7,'milestone',true) $$,
  'Scoped staff can publish the current draft'
);
select throws_ok(
  $$ update public.assessment_definitions set title='Bypassed publication' where id=pg_temp.assessment_definition() $$,
  '42501','permission denied for table assessment_definitions','Direct rubric updates cannot bypass the command'
);

do $$ begin perform pg_temp.assessment_actor(3); end $$;
select is((select count(*) from public.assessment_definitions where id=pg_temp.assessment_definition()),0::bigint,
  'Another cohort cannot look up a published rubric by ID');
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),
    (select id from public.cohort_memberships where user_id=auth.uid()),'draft','Wrong cohort evidence') $$,
  '42501','Assessment unavailable','Cross-cohort evidence submission is denied'
);

do $$ begin perform pg_temp.assessment_actor(1); end $$;
select is((select status::text from public.assessment_definitions where id=pg_temp.assessment_definition()),'published',
  'The enrolled learner can read the published rubric');
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),'submit',E' \t\n') $$,
  'P2404','Add evidence before submitting','Whitespace-only evidence cannot be submitted'
);
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'draft',null,'["javascript:alert(1)"]') $$,
  '22023','Assessment links must be valid HTTPS addresses','Unsafe link schemes are rejected in the RPC'
);
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'draft',null,'["https://example.test:65536/build"]') $$,
  '22023','Assessment links must be valid HTTPS addresses','Malformed ports cannot enter through the direct RPC'
);
select lives_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'draft','Private notes','["https://example.test/build"]') $$,
  'The learner can save private notes and a link'
);
select lives_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'draft','Private notes','["https://example.test/build"]') $$,
  'The first draft can be retried without creating another attempt'
);
select is((select count(*) from public.assessment_submissions),1::bigint,'First-attempt retry keeps one row');
do $$
begin
  perform set_config('test.f24_attempt_id',(select id::text from public.assessment_submissions
    where definition_id = pg_temp.assessment_definition()),true);
end $$;

do $$ begin perform pg_temp.assessment_actor(2); end $$;
select is((select count(*) from public.assessment_submissions where definition_id=pg_temp.assessment_definition()),0::bigint,
  'A same-cohort peer cannot read evidence');
do $$ begin perform pg_temp.assessment_actor(4); end $$;
select is((select count(*) from public.assessment_submissions where definition_id=pg_temp.assessment_definition()),0::bigint,
  'A scoped reviewer cannot read unsubmitted evidence');
select throws_ok(
  $$ insert into public.assessment_evaluator_assignments (submission_id,evaluator_id,assigned_by)
     values (current_setting('test.f24_attempt_id')::uuid,'f2400000-0000-4000-8000-000000000005',auth.uid()) $$,
  '42501','Submitted assessment unavailable for assignment','A scoped staff member cannot assign a private learner draft'
);

do $$ begin perform pg_temp.assessment_actor(1); end $$;
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'submit','Unconfirmed edit') $$,
  'P2401','Assessment evidence changed','The command requires the version of the draft being submitted'
);
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'withdraw',p_expected_updated_at => (select updated_at from public.assessment_submissions
        where id=current_setting('test.f24_attempt_id')::uuid)) $$,
  'P2407','Submit evidence before withdrawing it','A learner cannot withdraw an unsubmitted draft'
);
select results_eq(
  $$ select status::text,submitted_at,evidence,links from public.assessment_submissions
     where id=current_setting('test.f24_attempt_id')::uuid $$,
  $$ values ('draft'::text,null::timestamptz,'Private notes'::text,'["https://example.test/build"]'::jsonb) $$,
  'A rejected withdrawal preserves the private draft'
);

select lives_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'submit','Private notes','["https://example.test/build"]',
      (select updated_at from public.assessment_submissions where definition_id=pg_temp.assessment_definition())) $$,
  'The learner can submit the current draft'
);
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'draft','Alter history','[]',
      (select updated_at from public.assessment_submissions where definition_id=pg_temp.assessment_definition())) $$,
  'P2401','Assessment evidence changed','Submitted evidence cannot be edited'
);
select throws_ok(
  $$ update public.assessment_submissions set status='evaluated' where definition_id=pg_temp.assessment_definition() $$,
  '42501','permission denied for table assessment_submissions','Learners cannot set their own assessment outcome'
);

do $$ begin perform pg_temp.assessment_actor(4); end $$;
select is((select status::text from public.assessment_submissions where definition_id=pg_temp.assessment_definition()),'submitted',
  'A scoped supervisor can read submitted evidence');
select lives_ok(
  $$ insert into public.assessment_evaluator_assignments (submission_id,evaluator_id,assigned_by)
     values (current_setting('test.f24_attempt_id')::uuid,'f2400000-0000-4000-8000-000000000005',auth.uid()) $$,
  'The existing assignment path remains available for submitted evidence'
);
do $$ begin perform pg_temp.assessment_actor(5); end $$;
select is((select evidence from public.assessment_submissions where id=current_setting('test.f24_attempt_id')::uuid),
  'Private notes','The active eligible evaluator can read their assigned evidence');
do $$ begin perform pg_temp.assessment_actor(2); end $$;
select is((select count(*) from public.assessment_evaluator_assignments where submission_id=current_setting('test.f24_attempt_id')::uuid),
  0::bigint,'A peer cannot read private evaluator assignments');

do $$ begin perform pg_temp.assessment_actor(1); end $$;
select lives_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'withdraw','Ignored','[]',
      (select updated_at from public.assessment_submissions where definition_id=pg_temp.assessment_definition())) $$,
  'The learner can withdraw a submitted first attempt'
);
select results_eq(
  $$ select status::text,evidence,links from public.assessment_submissions where definition_id=pg_temp.assessment_definition() $$,
  $$ values ('withdrawn'::text,'Private notes'::text,'["https://example.test/build"]'::jsonb) $$,
  'Withdrawal preserves the original evidence and link'
);
select is(public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
    'withdraw'),current_setting('test.f24_attempt_id')::uuid,'Retrying a submitted withdrawal returns the same attempt');
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),'submit','Reopen the attempt') $$,
  'P2401','Assessment evidence changed','A withdrawn attempt cannot be reopened'
);
do $$ begin perform pg_temp.assessment_actor(5); end $$;
select throws_ok(
  $$ insert into public.assessment_evaluations (submission_id,evaluator_id,outcome,feedback)
     values (current_setting('test.f24_attempt_id')::uuid,auth.uid(),'competent','Stale feedback') $$,
  'P2401','Submitted assessment unavailable for evaluation','An assigned evaluator cannot evaluate withdrawn evidence'
);

reset role;
insert into public.assessment_submissions (definition_id,membership_id,attempt_number,status,evidence)
  select definition_id,membership_id,2,'submitted','Imported later attempt'
  from public.assessment_submissions where id=current_setting('test.f24_attempt_id')::uuid;
set local role authenticated;
do $$ begin perform pg_temp.assessment_actor(1); end $$;
select throws_ok(
  $$ select public.save_assessment_evidence(pg_temp.assessment_definition(),pg_temp.learner_membership(),
      'withdraw',p_expected_updated_at => (select updated_at from public.assessment_submissions where attempt_number=2)) $$,
  'P2401','Assessment evidence changed','The first-attempt command cannot rewrite a later imported attempt'
);

reset role;
select results_eq(
  $$ select (select count(*) from public.vc_transactions),(select count(*) from public.xp_transactions) $$,
  $$ select vc,xp from assessment_wallet_counts $$,
  'Assessment publication and evidence transitions do not write VC or XP'
);

set local role anon;
select ok(not has_function_privilege('anon','public.save_assessment_evidence(uuid,uuid,text,text,jsonb,timestamptz)','execute'),
  'Anonymous callers cannot execute the evidence command');
select * from finish();
rollback;
