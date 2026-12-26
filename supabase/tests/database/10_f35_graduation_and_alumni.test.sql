-- ============================================================================
-- Test Suite 10: F35 Continue after graduation (S16 / A01)
-- ============================================================================

begin;
select plan(28);

-- ---------------------------------------------------------------------------
-- Setup Fixtures
-- ---------------------------------------------------------------------------

-- 1. Create auth users and profiles
insert into auth.users (id, email)
values
  ('11111111-1111-4111-a111-111111111111', 'director@vedam.org'),
  ('22222222-2222-4222-a222-222222222222', 'lead@vedam.org'),
  ('33333333-3333-4333-a333-333333333333', 'grad_candidate@vedam.org'),
  ('44444444-4444-4444-a444-444444444444', 'next_student@vedam.org'),
  ('55555555-5555-4555-a555-555555555555', 'random_user@vedam.org')
on conflict (id) do nothing;

insert into public.profiles (id, full_name, display_name)
values
  ('11111111-1111-4111-a111-111111111111', 'Admin Director', 'Admin'),
  ('22222222-2222-4222-a222-222222222222', 'Curriculum Lead', 'Lead'),
  ('33333333-3333-4333-a333-333333333333', 'Student One', 'GraduateCandidate'),
  ('44444444-4444-4444-a444-444444444444', 'Student Two', 'NextCohortStudent'),
  ('55555555-5555-4555-a555-555555555555', 'Random Auditor', 'Auditor')
on conflict (id) do nothing;

-- 2. Create consent policy for applications and resolve D08 for GitHub account fixture
insert into public.policies (id, key, title) values
  ('10000000-0000-4000-a000-000000000001', 'consent', 'Applicant Consent');

insert into public.policy_versions (id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 1, 'approved',
   '11111111-1111-4111-a111-111111111111', '22222222-2222-4222-a222-222222222222', now() - interval '200 days', now() - interval '200 days');

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-4000-a000-000000000001',
    resolved_by = '11111111-1111-4111-a111-111111111111',
    resolved_at = now() - interval '200 days'
where code = 'D08';

-- 3. Create cohorts
insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years, planned_days, planned_sessions)
values
  ('20000000-1111-4111-a111-111111111111', 'TC01', 'Test Cohort 1', 101, 'active', array[1]::smallint[], 180, 26),
  ('20000000-2222-4222-a222-222222222222', 'TC02', 'Test Cohort 2', 102, 'draft', array[1]::smallint[], 180, 26);

-- 4. Create applications and active cohort membership for student 1
insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status,
  consent_policy_version_id, consent_given_at, decided_by, decided_at
)
values (
  'a1111111-1111-4111-a111-111111111111',
  '33333333-3333-4333-a333-333333333333',
  '20000000-1111-4111-a111-111111111111',
  1,
  'accepted',
  '11000000-0000-4000-a000-000000000001',
  now() - interval '190 days',
  '11111111-1111-4111-a111-111111111111',
  now() - interval '185 days'
);

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status, joined_at)
values
  ('40000000-1111-4111-a111-111111111111', '20000000-1111-4111-a111-111111111111', '33333333-3333-4333-a333-333333333333', 'a1111111-1111-4111-a111-111111111111', 1, 'active', now() - interval '180 days');

-- 5. Role grants for staff
insert into public.role_grants (id, user_id, role, scope_type, scope_id, reason, requested_by, decided_by, decided_at, status)
values
  ('60000000-1111-4111-a111-111111111111', '11111111-1111-4111-a111-111111111111', 'governance', 'global', null, 'Staff', '22222222-2222-4222-a222-222222222222', '55555555-5555-4555-a555-555555555555', now(), 'active'),
  ('60000000-2222-4222-a222-222222222222', '22222222-2222-4222-a222-222222222222', 'curriculum_lead', 'cohort', '20000000-1111-4111-a111-111111111111', 'Lead', '11111111-1111-4111-a111-111111111111', '55555555-5555-4555-a555-555555555555', now(), 'active');

-- 6. Give student 1 a wallet with valid award-backed XP and VC
insert into public.wallets (id, user_id)
values ('50000000-1111-4111-a111-111111111111', '33333333-3333-4333-a333-333333333333');

insert into public.github_accounts (user_id, github_user_id, login)
values ('33333333-3333-4333-a333-333333333333', 1001, 'grad-candidate');

insert into public.repositories (id, github_repo_id, full_name, html_url)
values ('70000000-1111-4111-a111-111111111111', 5001, 'vedam/test', 'https://github.com/vedam/test');

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id, state, merged_at, closed_at)
values ('71000000-1111-4111-a111-111111111111', '70000000-1111-4111-a111-111111111111', 9001, 1, 'PR 1', 'https://github.com/vedam/test/pull/1', 1001, 'merged', now(), now());

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status)
values ('72000000-1111-4111-a111-111111111111', '71000000-1111-4111-a111-111111111111', '40000000-1111-4111-a111-111111111111', '20000000-1111-4111-a111-111111111111', 'submitted');

update public.contribution_claims
set status = 'approved'
where id = '72000000-1111-4111-a111-111111111111';

insert into public.claim_decisions (id, claim_id, decided_by, decision, tier, policy_version_id, rationale, safe_explanation)
values ('73000000-1111-4111-a111-111111111111', '72000000-1111-4111-a111-111111111111', '11111111-1111-4111-a111-111111111111', 'approved', 'B2', '11000000-0000-4000-a000-000000000001', 'Approved at B2 rationale', 'Approved at B2 safe explanation');

insert into public.contribution_awards (id, claim_id, pull_request_id, claim_decision_id, tier, policy_version_id, total_xp, total_vc, issued_by)
values ('74000000-1111-4111-a111-111111111111', '72000000-1111-4111-a111-111111111111', '71000000-1111-4111-a111-111111111111', '73000000-1111-4111-a111-111111111111', 'B2', '11000000-0000-4000-a000-000000000001', 1500, 250, '11111111-1111-4111-a111-111111111111');

insert into public.xp_transactions (wallet_id, amount, kind, award_id, reason)
values ('50000000-1111-4111-a111-111111111111', 1500, 'contribution_award', '74000000-1111-4111-a111-111111111111', 'Capstone awards');

insert into public.vc_transactions (wallet_id, amount, kind, award_id, reason)
values ('50000000-1111-4111-a111-111111111111', 250, 'contribution_award', '74000000-1111-4111-a111-111111111111', 'Contribution awards');

-- ---------------------------------------------------------------------------
-- TEST 1: Graduation fails closed when D12 is unresolved
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-a222-222222222222', true);

select throws_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Completed all capstone milestones and handover',
      now() - interval '2 days',
      'Exemplary software engineering transcript'
    )$$,
  'P0001',
  'Blocked: policy decision D12 (Graduate and college-exit terms) is unresolved',
  'Test 1: Graduation fails closed when D12 is unresolved'
);

-- ---------------------------------------------------------------------------
-- TEST 2: Self-graduation is rejected (errcode 42501)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '33333333-3333-4333-a333-333333333333', true);

select throws_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Completed all capstone milestones and handover',
      now() - interval '2 days',
      'Self graduation attempt'
    )$$,
  '42501',
  null,
  'Test 2: Student cannot self-sign graduation'
);

-- ---------------------------------------------------------------------------
-- TEST 3: Unauthorized actor without curriculum_lead or governance is rejected
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '55555555-5555-4555-a555-555555555555', true);

select throws_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Completed all capstone milestones and handover',
      now() - interval '2 days'
    )$$,
  '42501',
  null,
  'Test 3: Unauthorized actor is rejected from signing graduation'
);

-- ---------------------------------------------------------------------------
-- Setup Policy: Resolve D12 via approved graduate_terms policy
-- ---------------------------------------------------------------------------
set local role postgres;

insert into public.policies (id, key, title, description, created_by)
values (
  '30000000-1111-4111-a111-111111111111',
  'graduate_terms',
  'Graduate and Alumni Terms',
  'Published alumni benefits and VC redemption window',
  '11111111-1111-4111-a111-111111111111'
);

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, config, unresolved_keys, public_summary, effective_from, approved_by, approved_at
)
values (
  '31000000-1111-4111-a111-111111111111',
  '30000000-1111-4111-a111-111111111111',
  1,
  'approved',
  '11111111-1111-4111-a111-111111111111',
  jsonb_build_object(
    'redemption_window_days', 90,
    'benefits', jsonb_build_array('community_access', 'alumni_directory', 'library_archive'),
    'vc_retention', 'Earned balances are never confiscated; VC remains in wallet for published redemption window'
  ),
  '{}'::text[],
  'Official graduate terms policy version 1',
  now() - interval '10 days',
  '22222222-2222-4222-a222-222222222222',
  now() - interval '10 days'
);

-- Mark decision D12 as resolved
update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '31000000-1111-4111-a111-111111111111',
    resolved_by = '11111111-1111-4111-a111-111111111111',
    resolved_at = now() - interval '10 days',
    resolution_notes = 'Approved graduate terms policy with 90-day redemption window'
where code = 'D12';

-- ---------------------------------------------------------------------------
-- TEST 4: Future handover completion date is rejected
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-a222-222222222222', true);

select throws_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Completed all capstone milestones and handover',
      now() + interval '5 days',
      'Transcript'
    )$$,
  '22023',
  'Handover completion timestamp cannot be in the future',
  'Test 4: Future handover date is rejected'
);

-- ---------------------------------------------------------------------------
-- TEST 5: Handover completion preceding enrollment is rejected
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Completed all capstone milestones and handover',
      now() - interval '200 days',
      'Transcript'
    )$$,
  '22023',
  'Handover completion timestamp cannot precede cohort enrollment date',
  'Test 5: Handover preceding enrollment is rejected'
);

-- ---------------------------------------------------------------------------
-- TEST 6: Non-substantive learning outcome (< 10 chars) is rejected
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Good',
      now() - interval '2 days',
      'Transcript'
    )$$,
  '22023',
  'Learning outcome must be substantive (at least 10 characters)',
  'Test 6: Short learning outcome is rejected'
);

-- The signer must see authoritative competence for the latest final attempt.
select throws_ok(
  $$select public.complete_graduation('40000000-1111-4111-a111-111111111111',
    'Completed final defense and handover', now() - interval '1 day')$$,
  'P2408',null,'Graduation requires a published final assessment'
);
reset role;
insert into public.cohort_days (cohort_id,day_number,planned_minutes)
values ('20000000-1111-4111-a111-111111111111',179,60)
on conflict (cohort_id,day_number) do nothing;

create function pg_temp.graduation_rubric() returns uuid language sql immutable as $$
  select '40000000-1111-4111-a111-111111111179'::uuid;
$$;
create function pg_temp.graduation_member() returns uuid language sql immutable as $$
  select '40000000-1111-4111-a111-111111111111'::uuid;
$$;
create function pg_temp.graduation_evidence(p_action text, p_evidence text default null) returns uuid language sql as $$
  select public.save_assessment_evidence(pg_temp.graduation_rubric(),pg_temp.graduation_member(),
    p_action,p_evidence,'[]',(select updated_at from public.assessment_submissions
      where definition_id=pg_temp.graduation_rubric() and membership_id=pg_temp.graduation_member()
      order by attempt_number desc limit 1));
$$;
grant execute on function pg_temp.graduation_rubric(), pg_temp.graduation_member(),
  pg_temp.graduation_evidence(text,text) to authenticated;
set local role authenticated;
select public.save_assessment_definition(pg_temp.graduation_rubric(),
  '20000000-1111-4111-a111-111111111111','D179','technical_defense',179,'Defense',
  '{"criteria":["Explain the implementation"],"individual_explanation":"Show individual work","failure_evidence":"Demonstrate recovery"}',
  'Show technical competence',p_publish => true);

select throws_ok(
  $$select public.complete_graduation(pg_temp.graduation_member(),
    'Completed final defense and handover', now() - interval '1 day')$$,
  'P2408',null,'A rubric with no submitted evidence cannot authorize graduation'
);

do $$
declare
  learner constant text := '33333333-3333-4333-a333-333333333333';
  signer constant text := '22222222-2222-4222-a222-222222222222';
  evaluator constant text := '11111111-1111-4111-a111-111111111111';
  attempt_id uuid;
  assignment_id uuid;
begin
  perform set_config('request.jwt.claim.sub', learner, true);
  attempt_id := pg_temp.graduation_evidence('submit','First defense evidence');
  perform set_config('request.jwt.claim.sub', signer, true);
  assignment_id := public.assign_assessment_evaluator(attempt_id,evaluator::uuid);
  perform set_config('request.jwt.claim.sub', evaluator, true);
  perform public.sign_assessment_evaluation(attempt_id,assignment_id,'reattempt_required',
    'Repeat the recovery demonstration','Individual work reviewed','Recovery incomplete','Demonstrate recovery');
  perform set_config('request.jwt.claim.sub', signer, true);
end $$;

select throws_ok(
  $$select public.complete_graduation(pg_temp.graduation_member(),
    'Completed final defense and handover', now() - interval '1 day')$$,
  'P2408',null,'Unresolved remediation blocks graduation'
);

-- Before signing was limited to one evaluation, another assessor decision
-- could be recorded on the same attempt. Keep both signed decisions intact.
reset role;
select set_config('request.jwt.claim.sub','11111111-1111-4111-a111-111111111111',true);
insert into public.assessment_evaluations
  (submission_id,evaluator_id,outcome,feedback,individual_explanation,failure_evidence,signed_at)
select id,auth.uid(),'competent','Legacy competent signature','Individual work accepted','Recovery reviewed',now() + interval '1 second'
from public.assessment_submissions where definition_id=pg_temp.graduation_rubric()
  and membership_id=pg_temp.graduation_member() and attempt_number=1;
set local role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-4222-a222-222222222222',true);
select throws_ok(
  $$select public.complete_graduation(pg_temp.graduation_member(),
    'Completed final defense and handover', now() - interval '1 day')$$,
  'P2408',null,'A later competent signature does not clear remediation on the same legacy attempt'
);

do $$
declare
  learner constant text := '33333333-3333-4333-a333-333333333333';
  signer constant text := '22222222-2222-4222-a222-222222222222';
  evaluator constant text := '11111111-1111-4111-a111-111111111111';
  attempt_id uuid;
  assignment_id uuid;
begin
  perform set_config('request.jwt.claim.sub', learner, true);
  perform pg_temp.graduation_evidence('reattempt');
  attempt_id := pg_temp.graduation_evidence('submit','Improved defense evidence');
  perform set_config('request.jwt.claim.sub', signer, true);
  assignment_id := public.assign_assessment_evaluator(attempt_id,evaluator::uuid);
  perform set_config('request.jwt.claim.sub', evaluator, true);
  perform set_config('test.f24_graduation_evaluation',
    public.sign_assessment_evaluation(attempt_id,assignment_id,'competent',
      'Recovery demonstrated','Individual work accepted','Failure and recovery explained')::text,true);
  perform set_config('request.jwt.claim.sub', signer, true);
end $$;

select results_eq(
  $$select e.outcome::text from public.assessment_evaluations e
    join public.assessment_submissions a on a.id=e.submission_id
    where a.definition_id=pg_temp.graduation_rubric()
      and a.membership_id=pg_temp.graduation_member() and a.attempt_number=1
    order by e.outcome::text$$,
  $$values ('competent'::text),('reattempt_required'::text)$$,
  'A successful reattempt leaves both legacy evaluation signatures in history'
);

-- ---------------------------------------------------------------------------
-- TEST 7: Valid graduation succeeds
-- ---------------------------------------------------------------------------
select lives_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Demonstrated competence in distributed systems build and technical defense',
      now() - interval '1 day',
      'Completed 180-day curriculum with distinction'
    )$$,
  'Test 7: Valid graduation completes successfully'
);

-- ---------------------------------------------------------------------------
-- TEST 8: Verify graduation record, membership status, and alumni membership
-- ---------------------------------------------------------------------------
set local role postgres;

select is(
  (select status from public.cohort_memberships where id = '40000000-1111-4111-a111-111111111111'),
  'graduated'::public.membership_status,
  'Test 8a: Cohort membership status updated to graduated'
);

select is(
  (select count(*)::integer from public.graduation_records where membership_id = '40000000-1111-4111-a111-111111111111'),
  1,
  'Test 8b: Exactly one graduation_records row created'
);

select is(
  (select metadata->'assessment_evaluation_ids' from public.audit_events
   where action='membership.graduated'
     and entity_id=(select id from public.graduation_records where membership_id=pg_temp.graduation_member())),
  jsonb_build_array(current_setting('test.f24_graduation_evaluation')),
  'Graduation audit identifies the accepted signed evaluation'
);

select is(
  (select count(*)::integer from public.alumni_memberships where membership_id = '40000000-1111-4111-a111-111111111111' and status = 'active'),
  1,
  'Test 8c: Trigger created active alumni_memberships row'
);

select is(
  (select count(*)::integer from public.membership_status_events where membership_id = '40000000-1111-4111-a111-111111111111' and to_status = 'graduated'),
  1,
  'Test 8d: Membership status event logged to_status = graduated'
);

-- ---------------------------------------------------------------------------
-- TEST 9: Duplicate graduation attempt is rejected
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-4222-a222-222222222222', true);

select throws_ok(
  $$select public.complete_graduation(
      '40000000-1111-4111-a111-111111111111',
      'Attempting duplicate graduation',
      now() - interval '1 day'
    )$$,
  '23505',
  'Member is already graduated',
  'Test 9: Duplicate graduation attempt fails cleanly'
);

-- ---------------------------------------------------------------------------
-- TEST 10: Status reversal of graduated membership is strictly forbidden
-- ---------------------------------------------------------------------------
set local role postgres;

select throws_ok(
  $$update public.cohort_memberships set status = 'active', graduated_at = null where id = '40000000-1111-4111-a111-111111111111'$$,
  'P0001',
  'Graduated memberships cannot change status',
  'Test 10: Graduated status cannot be reversed'
);

-- ---------------------------------------------------------------------------
-- TEST 11: Balance & Lifetime XP Preservation
-- ---------------------------------------------------------------------------
-- Wallet balance and lifetime XP must be exactly 1500 XP and 250 VC as seeded
select is(
  (select sum(amount)::integer from public.xp_transactions where wallet_id = '50000000-1111-4111-a111-111111111111'),
  1500,
  'Test 11a: Graduate lifetime XP balance is 100% preserved (1500 XP)'
);

select is(
  (select sum(amount)::integer from public.vc_transactions where wallet_id = '50000000-1111-4111-a111-111111111111'),
  250,
  'Test 11b: Graduate VC balance is 100% preserved (250 VC)'
);

-- ---------------------------------------------------------------------------
-- TEST 12: Zero Automatic Mentor Powers (Privilege Separation)
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::integer from public.role_grants where user_id = '33333333-3333-4333-a333-333333333333'),
  0,
  'Test 12: Graduation never creates mentor or staff role grants'
);

-- ---------------------------------------------------------------------------
-- TEST 13: New Cohort Admission Independence (No Reset of Lifetime XP)
-- ---------------------------------------------------------------------------
-- Admit Student Two into Cohort 2
insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status,
  consent_policy_version_id, consent_given_at, decided_by, decided_at
)
values (
  'a2222222-2222-4222-a222-222222222222',
  '44444444-4444-4444-a444-444444444444',
  '20000000-2222-4222-a222-222222222222',
  1,
  'accepted',
  '11000000-0000-4000-a000-000000000001',
  now() - interval '10 days',
  '11111111-1111-4111-a111-111111111111',
  now() - interval '5 days'
);

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status)
values
  ('40000000-2222-4222-a222-222222222222', '20000000-2222-4222-a222-222222222222', '44444444-4444-4444-a444-444444444444', 'a2222222-2222-4222-a222-222222222222', 1, 'active');

-- Verify graduate's wallet and XP are untouched by new cohort admission
select is(
  (select sum(amount)::integer from public.xp_transactions where wallet_id = '50000000-1111-4111-a111-111111111111'),
  1500,
  'Test 13: Admission of next cohort does not reset or alter graduate lifetime XP'
);

-- ---------------------------------------------------------------------------
-- TEST 14: Graduate reads own graduation record and alumni membership
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-a333-333333333333', true);

select is(
  (select count(*)::integer from public.graduation_records where membership_id = '40000000-1111-4111-a111-111111111111'),
  1,
  'Test 14a: Graduate can select own graduation record under RLS'
);

select is(
  (select count(*)::integer from public.alumni_memberships where user_id = '33333333-3333-4333-a333-333333333333'),
  1,
  'Test 14b: Graduate can select own alumni membership under RLS'
);

-- ---------------------------------------------------------------------------
-- TEST 15: Graduate updates own directory_opt_in preference
-- ---------------------------------------------------------------------------
select lives_ok(
  $$update public.alumni_memberships set directory_opt_in = true where user_id = '33333333-3333-4333-a333-333333333333'$$,
  'Test 15a: Graduate can update own directory_opt_in'
);

select is(
  (select directory_opt_in from public.alumni_memberships where user_id = '33333333-3333-4333-a333-333333333333'),
  true,
  'Test 15b: Directory opt-in successfully changed to true'
);

-- ---------------------------------------------------------------------------
-- TEST 16: Unauthorized student cannot read another graduate's records
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '44444444-4444-4444-a444-444444444444', true);

select is(
  (select count(*)::integer from public.graduation_records where membership_id = '40000000-1111-4111-a111-111111111111'),
  0,
  'Test 16: Unrelated student cannot read another member graduation record (RLS yields 0 rows)'
);

select * from finish();
rollback;
