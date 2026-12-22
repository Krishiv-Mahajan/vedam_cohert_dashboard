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
  $$ select public.assign_assessment_evaluator(current_setting('test.f24_attempt_id')::uuid,
     'f2400000-0000-4000-8000-000000000005') $$,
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
  $$ select public.assign_assessment_evaluator(current_setting('test.f24_attempt_id')::uuid,
     'f2400000-0000-4000-8000-000000000005') $$,
  'The assignment command is available for submitted evidence'
);
do $$ begin
  perform set_config('test.f24_assignment_id',(select id::text from public.assessment_evaluator_assignments
    where submission_id=current_setting('test.f24_attempt_id')::uuid),true);
  perform pg_temp.assessment_actor(5);
end $$;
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
  $$ select public.sign_assessment_evaluation(current_setting('test.f24_attempt_id')::uuid,
     current_setting('test.f24_assignment_id')::uuid,'competent','Stale feedback') $$,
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

do $$ begin perform pg_temp.assessment_actor(2); end $$;
create function pg_temp.peer_evidence(p_action text, p_evidence text default null) returns uuid language sql as $$
  select public.save_assessment_evidence(pg_temp.assessment_definition(),
    (select id from public.cohort_memberships where user_id=auth.uid()),p_action,p_evidence,'[]',
    (select updated_at from public.assessment_submissions where definition_id=pg_temp.assessment_definition()
      order by attempt_number desc limit 1));
$$;
select lives_ok($$ select pg_temp.peer_evidence('submit','First evidence') $$,'A learner can submit their first attempt');
select lives_ok($$ select pg_temp.peer_evidence('withdraw') $$,'The learner can withdraw their first submitted attempt');
select lives_ok($$ select pg_temp.peer_evidence('reattempt') $$,'A withdrawn first submission can restart');
select results_eq(
  $$ select a.status::text,a.evidence,b.status::text,b.evidence
     from public.assessment_submissions a join public.assessment_submissions b on b.previous_attempt_id=a.id
     where a.definition_id=pg_temp.assessment_definition() $$,
  $$ values ('withdrawn'::text,'First evidence'::text,'draft'::text,null::text) $$,
  'The replacement draft links to the first withdrawn attempt and preserves its evidence'
);
select lives_ok($$ select pg_temp.peer_evidence('submit','Replacement evidence') $$,'The replacement draft can be submitted');

reset role;
update public.profiles set display_name = 'Defense Evaluator'
where id = 'f2400000-0000-4000-8000-000000000005';
set local role authenticated;
do $$ begin perform pg_temp.assessment_actor(4); end $$;
select lives_ok(
  $$ select public.save_assessment_definition('f2400000-0000-4000-8000-000000000041',
    'f2400000-0000-4000-8000-000000000020','D179','technical_defense',179,'Defense',
    '{"criteria":["Explain the design"],"individual_explanation":"Explain your part","failure_evidence":"Show a failure"}',
    'Document the handover evidence',p_publish => true) $$,
  'A staff member can publish the Day 179 defense'
);

create function pg_temp.defense() returns uuid language sql immutable as $$
  select 'f2400000-0000-4000-8000-000000000041'::uuid;
$$;
create function pg_temp.defense_attempt(p_number integer) returns uuid language sql stable as $$
  select id from public.assessment_submissions where definition_id=pg_temp.defense() and attempt_number=p_number;
$$;
create function pg_temp.defense_command(p_action text, p_number integer, p_evidence text default null)
returns uuid language sql as $$
  select public.save_assessment_evidence(pg_temp.defense(),pg_temp.learner_membership(),p_action,p_evidence,'[]',
    (select updated_at from public.assessment_submissions where id=pg_temp.defense_attempt(p_number)));
$$;
create function pg_temp.defense_assignment() returns uuid language sql stable as $$
  select current_setting('test.f24_defense_assignment', true)::uuid;
$$;

do $$ begin perform pg_temp.assessment_actor(1); end $$;
select throws_ok($$ select pg_temp.defense_command('reattempt',1) $$,
  'P2405','Withdraw submitted evidence or receive a signed remediation outcome before starting another attempt','A reattempt cannot start before a signed decision');
select lives_ok($$ select pg_temp.defense_command('submit',1,'Initial defense evidence') $$,'The learner submits a defense');
do $$ begin
  perform set_config('test.f24_defense_attempt',pg_temp.defense_attempt(1)::text,true);
end $$;

do $$ begin perform pg_temp.assessment_actor(3); end $$;
select throws_ok($$ select public.list_assessment_evaluators(current_setting('test.f24_defense_attempt')::uuid) $$,
  '42501','Submitted assessment unavailable for assignment','Candidate directory is scoped to the assessment');
select throws_ok($$ select public.assign_assessment_evaluator(current_setting('test.f24_defense_attempt')::uuid,auth.uid()) $$,
  '42501','Submitted assessment unavailable for assignment','An outsider cannot assign on a known submission ID');

do $$ begin perform pg_temp.assessment_actor(4); end $$;
select is((select count(*) from public.list_assessment_evaluators(pg_temp.defense_attempt(1))),1::bigint,
  'Only one independent in-scope evaluator is listed');
select is((select count(*) from public.list_assessment_evaluators(pg_temp.defense_attempt(1),'DEFENSE')),1::bigint,
  'Candidate search matches the scoped evaluator by name');
select throws_ok($$ select public.assign_assessment_evaluator(pg_temp.defense_attempt(1),auth.uid()) $$,
  '42501','Evaluator is not an eligible, unconflicted assessor for this learner','Staff cannot assign themselves');
select throws_ok($$ select public.assign_assessment_evaluator(pg_temp.defense_attempt(1),'f2400000-0000-4000-8000-000000000001') $$,
  '42501','Evaluator is not an eligible, unconflicted assessor for this learner','A learner cannot assess their own defense');
select throws_ok(
  $$ insert into public.assessment_evaluator_assignments (submission_id,evaluator_id,assigned_by)
     values (pg_temp.defense_attempt(1),'f2400000-0000-4000-8000-000000000005',auth.uid()) $$,
  '42501','permission denied for table assessment_evaluator_assignments','Direct assignments cannot bypass the command');
do $$ begin
  perform set_config('test.f24_defense_assignment',public.assign_assessment_evaluator(pg_temp.defense_attempt(1),
    'f2400000-0000-4000-8000-000000000005')::text,true);
end $$;
select is(public.assign_assessment_evaluator(pg_temp.defense_attempt(1),'f2400000-0000-4000-8000-000000000005'),
  pg_temp.defense_assignment(),'Assignment retry returns the existing row');
select throws_ok(
  $$ select public.end_assessment_evaluator(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),E'\t\n') $$,
  '22023','Provide a reason for ending the assignment','Ending requires a substantive reason');
select is(public.end_assessment_evaluator(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),'Availability changed'),
  pg_temp.defense_assignment(),'Staff can end a pending assignment');
select is(public.end_assessment_evaluator(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),'Availability changed'),
  pg_temp.defense_assignment(),'Ending the same assignment is idempotent');

do $$ begin perform pg_temp.assessment_actor(5); end $$;
select is((select count(*) from public.assessment_submissions where id=current_setting('test.f24_defense_attempt')::uuid),0::bigint,
  'Ending an assignment closes the evaluator evidence access');
select is((select count(*) from public.assessment_definitions where id=pg_temp.defense()),0::bigint,
  'Ending the assignment also removes the evaluator-only rubric access');
select throws_ok($$ select public.sign_assessment_evaluation(current_setting('test.f24_defense_attempt')::uuid,
    pg_temp.defense_assignment(),'competent','Stale signature','Individual explanation','Failure evidence') $$,
  '42501','Only an assigned, unconflicted evaluator can sign this assessment','An ended assignment cannot be used to sign');

do $$ begin
  perform pg_temp.assessment_actor(4);
  perform set_config('test.f24_ended_assignment',pg_temp.defense_assignment()::text,true);
  perform set_config('test.f24_defense_assignment',public.assign_assessment_evaluator(pg_temp.defense_attempt(1),
    'f2400000-0000-4000-8000-000000000005')::text,true);
  perform pg_temp.assessment_actor(5);
end $$;
select isnt(pg_temp.defense_assignment(),current_setting('test.f24_ended_assignment')::uuid,
  'Reassignment preserves the ended record with a different assignment ID');
select throws_ok($$ select public.sign_assessment_evaluation(pg_temp.defense_attempt(1),
    current_setting('test.f24_ended_assignment')::uuid,'competent','Stale signature','Individual explanation','Failure evidence') $$,
  '42501','Only an assigned, unconflicted evaluator can sign this assessment','Reassignment cannot revive a stale signing form');
select is((select title from public.assessment_definitions where id=pg_temp.defense()),'Defense',
  'An assigned evaluator can read the published rubric without a cohort membership');

insert into public.conflict_declarations (user_id,subject_user_id,reason,declared_by)
values (auth.uid(),'f2400000-0000-4000-8000-000000000001','Declared evaluator conflict',auth.uid());
select is((select count(*) from public.assessment_submissions where id=current_setting('test.f24_defense_attempt')::uuid),0::bigint,
  'A new conflict removes assigned evidence access');
select is((select count(*) from public.assessment_definitions where id=pg_temp.defense()),0::bigint,
  'A new conflict also removes the evaluator-only rubric access');
select throws_ok($$ select public.sign_assessment_evaluation(current_setting('test.f24_defense_attempt')::uuid,
    pg_temp.defense_assignment(),'competent','Conflicted signature','Individual explanation','Failure evidence') $$,
  '42501','Only an assigned, unconflicted evaluator can sign this assessment','A conflicted defense evaluator cannot sign');
reset role;
update public.conflict_declarations set withdrawn_by=user_id, withdrawn_at=now()
where user_id='f2400000-0000-4000-8000-000000000005' and withdrawn_at is null;
set local role authenticated;

select throws_ok($$ insert into public.assessment_evaluations (submission_id,evaluator_id,outcome,feedback)
    values (pg_temp.defense_attempt(1),auth.uid(),'competent','Unsigned write') $$,
  '42501','permission denied for table assessment_evaluations','Direct writes cannot bypass validated signing');
select throws_ok($$ select public.sign_assessment_evaluation(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),
    'reattempt_required','Repeat the defense','Individual explanation','Failure evidence',E'\t\n') $$,
  '22023','Provide feedback and remediation for an incomplete assessment','Incomplete outcomes require a remediation plan');
select throws_ok($$ select public.sign_assessment_evaluation(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),
    'competent','Complete','Individual explanation',E'\t\n') $$,
  '22023','Capstone and defense evaluations need individual explanation and failure evidence','Defense evidence must be substantive');
select lives_ok($$ select public.sign_assessment_evaluation(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),
    'reattempt_required','Repeat the defense','Individual explanation','Failure evidence','Explain the recovery') $$,
  'The evaluator can sign a remediation outcome');
select is(public.sign_assessment_evaluation(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),
    'reattempt_required','Repeat the defense','Individual explanation','Failure evidence','Explain the recovery'),
  (select id from public.assessment_evaluations where submission_id=pg_temp.defense_attempt(1)),
  'An identical signing retry returns the immutable outcome');
select throws_ok($$ select public.sign_assessment_evaluation(pg_temp.defense_attempt(1),pg_temp.defense_assignment(),
    'competent','Replace the previous outcome','Individual explanation','Failure evidence') $$,
  'P2401','A signed assessment outcome cannot be changed','A signed outcome cannot be replaced');

do $$ begin perform pg_temp.assessment_actor(2); end $$;
select is((select count(*) from public.assessment_evaluations),0::bigint,'Peer cannot read evaluation feedback');
do $$ begin perform pg_temp.assessment_actor(1); end $$;
select is((select remediation_plan from public.assessment_evaluations where submission_id=pg_temp.defense_attempt(1)),
  'Explain the recovery','The learner can read their own signed remediation instructions');
select lives_ok($$ select pg_temp.defense_command('reattempt',1) $$,'Remediation opens a new draft');
select is(pg_temp.defense_command('reattempt',1),pg_temp.defense_attempt(2),'Retry does not create extra attempts');
select is((select previous_attempt_id from public.assessment_submissions where id=pg_temp.defense_attempt(2)),
  pg_temp.defense_attempt(1),'A reattempt links to the retained evidence');
select is((select evidence from public.assessment_submissions where id=pg_temp.defense_attempt(2)),
  null::text,'A reattempt does not copy earlier evidence');
select lives_ok($$ select pg_temp.defense_command('draft',2,'Saved reattempt evidence') $$,'The learner can save a follow-up draft');
select throws_ok($$ select pg_temp.defense_command('withdraw',2) $$,
  'P2407','Submit evidence before withdrawing it','The shared withdrawal guard also rejects a reattempt draft');
select results_eq(
  $$ select status::text,submitted_at,evidence from public.assessment_submissions where id=pg_temp.defense_attempt(2) $$,
  $$ values ('draft'::text,null::timestamptz,'Saved reattempt evidence'::text) $$,
  'A rejected withdrawal preserves the reattempt draft and its evidence'
);
select lives_ok($$ select pg_temp.defense_command('submit',2,'Updated defense evidence') $$,'The learner can submit a new attempt');
select lives_ok($$ select pg_temp.defense_command('withdraw',2) $$,'Learner can withdraw the workflow-created attempt');
select lives_ok($$ select pg_temp.defense_command('reattempt',2) $$,'A withdrawn follow-up can restart without editing history');
select results_eq(
  $$ select status::text,evidence from public.assessment_submissions where id=pg_temp.defense_attempt(2) $$,
  $$ values ('withdrawn'::text,'Updated defense evidence'::text) $$,
  'A submitted follow-up stays withdrawn with its original evidence after restarting'
);
select lives_ok($$ select pg_temp.defense_command('submit',3,'Final defense evidence') $$,'The next attempt is separately submitted');
do $$ begin
  perform pg_temp.assessment_actor(4);
  perform set_config('test.f24_defense_assignment',public.assign_assessment_evaluator(pg_temp.defense_attempt(3),
    'f2400000-0000-4000-8000-000000000005')::text,true);
  perform pg_temp.assessment_actor(5);
end $$;
select lives_ok($$ select public.sign_assessment_evaluation(pg_temp.defense_attempt(3),pg_temp.defense_assignment(),
    'competent','Defense accepted','Individual explanation','Failure evidence') $$,
  'Competence can be signed with no external merge dependency');
do $$ begin perform pg_temp.assessment_actor(1); end $$;
select throws_ok($$ select pg_temp.defense_command('reattempt',3) $$,
  'P2405','Withdraw submitted evidence or receive a signed remediation outcome before starting another attempt','A competent attempt does not reopen');

reset role;
select is((select count(*) from public.audit_events where action='assessment.evaluation.signed'),2::bigint,
  'Each signed evaluation writes one audit event, including on retry');
select is((select count(*) from public.graduation_records where membership_id=pg_temp.learner_membership()),0::bigint,
  'Competence does not create a graduation record');
select is((select status::text from public.cohort_memberships where id=pg_temp.learner_membership()),'active',
  'Evaluation does not change enrolment status');
select ok(not has_function_privilege('anon','public.sign_assessment_evaluation(uuid,uuid,public.assessment_outcome,text,text,text,text)','execute'),
  'Anonymous callers cannot sign an assessment');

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
