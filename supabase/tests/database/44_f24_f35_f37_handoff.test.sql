-- ============================================================================
-- Test Suite 42: F24/F35/F37 end-to-end graduation, alumni, and benefits handoff
-- Issue #119 — runs purely inside a rolled-back transaction using an isolated
-- synthetic D12 graduate_terms policy version. Never alters live policy state.
-- ============================================================================

begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Fixtures
insert into auth.users (id, email) values
  ('42000000-0000-4000-8000-000000000001', 'f119-gov@example.test'),
  ('42000000-0000-4000-8000-000000000002', 'f119-lead@example.test'),
  ('42000000-0000-4000-8000-000000000003', 'f119-grad@example.test'),
  ('42000000-0000-4000-8000-000000000004', 'f119-exit@example.test'),
  ('42000000-0000-4000-8000-000000000005', 'f119-peer@example.test');

insert into public.policies (id, key, title) values
  ('42100000-0000-4000-8000-000000000001', 'f119_consent', 'F119 Synthetic Consent');

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('42110000-0000-4000-8000-000000000001', '42100000-0000-4000-8000-000000000001', 1, 'approved', '{}', '{}',
   '42000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000002',
   now() - interval '200 days', now() - interval '200 days');

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '42110000-0000-4000-8000-000000000001',
    resolved_by = '42000000-0000-4000-8000-000000000001',
    resolved_at = now() - interval '200 days'
where code = 'D08';

-- Cohorts: Cohort 1 (graduation + early exit) and Cohort 2 (new cohort continuity check)
insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years, planned_days, planned_sessions) values
  ('42200000-0000-4000-8000-000000000001', 'F119-C1', 'F119 Cohort 1', 919, 'active', array[1]::smallint[], 180, 26),
  ('42200000-0000-4000-8000-000000000002', 'F119-C2', 'F119 Cohort 2', 920, 'active', array[1]::smallint[], 180, 26);

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at) values
  ('42300000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000003', '42200000-0000-4000-8000-000000000001', 1, 'accepted', '42110000-0000-4000-8000-000000000001', now() - interval '190 days', '42000000-0000-4000-8000-000000000001', now() - interval '185 days'),
  ('42300000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000004', '42200000-0000-4000-8000-000000000001', 1, 'accepted', '42110000-0000-4000-8000-000000000001', now() - interval '190 days', '42000000-0000-4000-8000-000000000001', now() - interval '185 days'),
  ('42300000-0000-4000-8000-000000000003', '42000000-0000-4000-8000-000000000005', '42200000-0000-4000-8000-000000000001', 1, 'accepted', '42110000-0000-4000-8000-000000000001', now() - interval '190 days', '42000000-0000-4000-8000-000000000001', now() - interval '185 days'),
  ('42300000-0000-4000-8000-000000000004', '42000000-0000-4000-8000-000000000003', '42200000-0000-4000-8000-000000000002', 1, 'accepted', '42110000-0000-4000-8000-000000000001', now() - interval '5 days', '42000000-0000-4000-8000-000000000001', now() - interval '4 days');

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status, joined_at) values
  ('42400000-0000-4000-8000-000000000001', '42200000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000003', '42300000-0000-4000-8000-000000000001', 1, 'active', now() - interval '180 days'),
  ('42400000-0000-4000-8000-000000000002', '42200000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000004', '42300000-0000-4000-8000-000000000002', 1, 'active', now() - interval '180 days'),
  ('42400000-0000-4000-8000-000000000003', '42200000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000005', '42300000-0000-4000-8000-000000000003', 1, 'active', now() - interval '180 days');

-- Staff roles
insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, decided_by, decided_at, status) values
  ('42000000-0000-4000-8000-000000000001', 'governance', 'global', null, 'F119 fixture', '42000000-0000-4000-8000-000000000005', '42000000-0000-4000-8000-000000000002', now(), 'active'),
  ('42000000-0000-4000-8000-000000000002', 'curriculum_lead', 'cohort', '42200000-0000-4000-8000-000000000001', 'F119 fixture', '42000000-0000-4000-8000-000000000005', '42000000-0000-4000-8000-000000000001', now(), 'active');

-- Historic portfolio, wallet, XP, and VC for graduate candidate
insert into public.portfolios (id, user_id, public_slug, public_display_name, headline) values
  ('42500000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000003', 'f119-grad-portfolio', 'F119 Grad', 'Systems Builder');

insert into public.wallets (id, user_id) values
  ('42600000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000003');

insert into public.github_accounts (user_id, github_user_id, login) values
  ('42000000-0000-4000-8000-000000000003', 421001, 'f119-grad');

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('42700000-0000-4000-8000-000000000001', 425001, 'vedam/f119-repo', 'https://github.com/vedam/f119-repo');

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id, state, merged_at, closed_at) values
  ('42710000-0000-4000-8000-000000000001', '42700000-0000-4000-8000-000000000001', 429001, 1, 'F119 PR', 'https://github.com/vedam/f119-repo/pull/1', 421001, 'merged', now(), now());

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status) values
  ('42720000-0000-4000-8000-000000000001', '42710000-0000-4000-8000-000000000001', '42400000-0000-4000-8000-000000000001', '42200000-0000-4000-8000-000000000001', 'submitted');

update public.contribution_claims
set status = 'approved'
where id = '42720000-0000-4000-8000-000000000001';

insert into public.claim_decisions (id, claim_id, decided_by, decision, tier, policy_version_id, rationale, safe_explanation) values
  ('42730000-0000-4000-8000-000000000001', '42720000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', 'approved', 'B2', '42110000-0000-4000-8000-000000000001', 'F119 B2', 'F119 B2 approved');

insert into public.contribution_awards (id, claim_id, pull_request_id, claim_decision_id, tier, policy_version_id, total_xp, total_vc, issued_by) values
  ('42740000-0000-4000-8000-000000000001', '42720000-0000-4000-8000-000000000001', '42710000-0000-4000-8000-000000000001', '42730000-0000-4000-8000-000000000001', 'B2', '42110000-0000-4000-8000-000000000001', 1200, 300, '42000000-0000-4000-8000-000000000001');

insert into public.xp_transactions (wallet_id, amount, kind, award_id, reason) values
  ('42600000-0000-4000-8000-000000000001', 1200, 'contribution_award', '42740000-0000-4000-8000-000000000001', 'Lifetime XP fixture');

insert into public.vc_transactions (wallet_id, amount, kind, award_id, reason) values
  ('42600000-0000-4000-8000-000000000001', 300, 'contribution_award', '42740000-0000-4000-8000-000000000001', 'Posted VC fixture');

-- Unconfirmed sponsored benefit (must remain disabled / invisible to graduate)
insert into public.reward_items (id, name, description, kind, status) values
  ('42800000-0000-4000-8000-000000000001', 'F119 Unconfirmed Pass', 'Pending provider rights', 'benefit', 'proposed');

-- 1. Unresolved D12 blocks graduation
set local role authenticated;
set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$select public.complete_graduation('42400000-0000-4000-8000-000000000001', 'Completed capstone and handover verification', now() - interval '1 day', 'High distinction')$$,
  'P0001', null, 'unresolved D12 blocks graduation'
);

-- 2. Approve an isolated synthetic effective D12 graduate_terms policy
reset role;
insert into public.policies (id, key, title)
values ('42120000-0000-4000-8000-000000000001', 'graduate_terms', 'Synthetic Graduate Terms (Isolated Test)')
on conflict (key) do update set title = excluded.title;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from)
select '42130000-0000-4000-8000-000000000001', p.id,
       coalesce((select max(version_number) from public.policy_versions where policy_id = p.id), 0) + 1,
       'approved',
       '{"redemption_window_days": 60, "benefits": ["alumni_directory"], "vc_retention": "Synthetic test retention terms"}'::jsonb,
       '{}',
       '42000000-0000-4000-8000-000000000001',
       '42000000-0000-4000-8000-000000000002',
       now() - interval '1 day',
       now() - interval '1 day'
from public.policies p where p.key = 'graduate_terms';

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '42130000-0000-4000-8000-000000000001',
    resolved_by = '42000000-0000-4000-8000-000000000001',
    resolved_at = now() - interval '1 day'
where code = 'D12';

-- Complete real F24 capstone + Day 179 technical defense assessments before graduation
insert into public.cohort_days (cohort_id, day_number, title, planned_minutes) values
  ('42200000-0000-4000-8000-000000000001', 175, 'Capstone', 60),
  ('42200000-0000-4000-8000-000000000001', 179, 'Technical Defense', 60);

-- Unpassed capstone blocks graduation with P2408
insert into public.assessment_definitions (id, cohort_id, code, kind, day_number, title, rubric, evidence_expectations, status, published_by, published_at) values
  ('42900000-0000-4000-8000-000000000001', '42200000-0000-4000-8000-000000000001', 'CAP1', 'capstone', 175, 'Final Capstone',
   '{"criteria":["Ship"],"individual_explanation":"Explained","failure_evidence":"Tested"}'::jsonb, 'Repo URL', 'published',
   '42000000-0000-4000-8000-000000000002', now() - interval '10 days'),
  ('42900000-0000-4000-8000-000000000002', '42200000-0000-4000-8000-000000000001', 'DEF1', 'technical_defense', 179, 'Day 179 Defense',
   '{"criteria":["Defend"],"individual_explanation":"Explained","failure_evidence":"Tested"}'::jsonb, 'Notes', 'published',
   '42000000-0000-4000-8000-000000000002', now() - interval '5 days');

set local role authenticated;
set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok(
  $$select public.complete_graduation('42400000-0000-4000-8000-000000000001', 'Completed capstone and handover verification', now() - interval '1 day', 'Too early')$$,
  'P2408', null, 'missing signed competent final assessments block graduation'
);

-- Student submits both final assessments
set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000003","role":"authenticated"}';
select set_config('test.cap_sub', public.save_assessment_evidence('42900000-0000-4000-8000-000000000001', '42400000-0000-4000-8000-000000000001', 'submit', 'Capstone evidence', '["https://example.test/cap"]'::jsonb)::text, true);
select set_config('test.def_sub', public.save_assessment_evidence('42900000-0000-4000-8000-000000000002', '42400000-0000-4000-8000-000000000001', 'submit', 'Defense evidence', '["https://example.test/def"]'::jsonb)::text, true);

-- Curriculum lead assigns independent governance evaluator; evaluator signs both competent
set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}';
select set_config('test.cap_asgn', public.assign_assessment_evaluator(current_setting('test.cap_sub')::uuid, '42000000-0000-4000-8000-000000000001')::text, true);
select set_config('test.def_asgn', public.assign_assessment_evaluator(current_setting('test.def_sub')::uuid, '42000000-0000-4000-8000-000000000001')::text, true);

set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.sign_assessment_evaluation(current_setting('test.cap_sub')::uuid, current_setting('test.cap_asgn')::uuid, 'competent', 'Solid capstone', 'Clear individual walkthrough', 'Reproduced failure case');
select public.sign_assessment_evaluation(current_setting('test.def_sub')::uuid, current_setting('test.def_asgn')::uuid, 'competent', 'Solid defense', 'Clear individual walkthrough', 'Reproduced failure case');

set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$select public.complete_graduation('42400000-0000-4000-8000-000000000001', 'Completed capstone and handover verification', now() - interval '1 day', 'Synthetic pass')$$,
  'graduation succeeds with approved synthetic effective D12 policy'
);

-- 3. Alumni membership created automatically with default directory_opt_in = false
reset role;
select is(
  (select status::text from public.cohort_memberships where id = '42400000-0000-4000-8000-000000000001'),
  'graduated',
  'cohort membership transitions to graduated'
);
select is(
  (select directory_opt_in from public.alumni_memberships where membership_id = '42400000-0000-4000-8000-000000000001'),
  false,
  'alumni membership defaults to directory_opt_in = false'
);
select is(
  (select terms_policy_version_id from public.alumni_memberships where membership_id = '42400000-0000-4000-8000-000000000001'),
  '42130000-0000-4000-8000-000000000001'::uuid,
  'alumni membership binds to the approved synthetic D12 policy version'
);
select is(
  (select count(*) from public.role_grants where user_id = '42000000-0000-4000-8000-000000000003' and role = 'mentor' and status = 'active'),
  0::bigint,
  'graduation does not auto-grant mentor powers'
);

-- 4. Enroll the graduate into a NEW cohort -> historical portfolio, XP, VC preserved; no mentor powers
insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status, joined_at) values
  ('42400000-0000-4000-8000-000000000004', '42200000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000003', '42300000-0000-4000-8000-000000000004', 1, 'active', now());

select is(
  (select sum(amount) from public.xp_transactions where wallet_id = '42600000-0000-4000-8000-000000000001'),
  1200::bigint,
  'lifetime XP is preserved after graduation and new cohort enrollment'
);
select is(
  (select sum(amount) from public.vc_transactions where wallet_id = '42600000-0000-4000-8000-000000000001'),
  300::bigint,
  'posted VC is preserved after graduation and new cohort enrollment'
);
select is(
  (select count(*) from public.portfolios where user_id = '42000000-0000-4000-8000-000000000003'),
  1::bigint,
  'historic portfolio record is preserved on the same account'
);
select is(
  (select count(*) from public.role_grants where user_id = '42000000-0000-4000-8000-000000000003' and role = 'mentor' and status = 'active'),
  0::bigint,
  'new cohort enrollment does not auto-grant mentor powers'
);

-- 5. Directory opt-in and withdrawal via RLS (own record only)
set local role authenticated;
set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000003","role":"authenticated"}';
select lives_ok(
  $$update public.alumni_memberships set directory_opt_in = true where membership_id = '42400000-0000-4000-8000-000000000001'$$,
  'graduate can opt in to alumni directory'
);
select is(
  (select directory_opt_in from public.alumni_memberships where membership_id = '42400000-0000-4000-8000-000000000001'),
  true,
  'directory opt-in persists as true'
);
select lives_ok(
  $$update public.alumni_memberships set directory_opt_in = false where membership_id = '42400000-0000-4000-8000-000000000001'$$,
  'graduate can withdraw alumni directory opt-in'
);
select is(
  (select directory_opt_in from public.alumni_memberships where membership_id = '42400000-0000-4000-8000-000000000001'),
  false,
  'directory withdrawal persists as false'
);

-- 6. Peer cannot mutate graduate directory opt-in; unconfirmed sponsored benefit stays invisible
set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000005","role":"authenticated"}';
update public.alumni_memberships set directory_opt_in = true where membership_id = '42400000-0000-4000-8000-000000000001';
reset role;
select is(
  (select directory_opt_in from public.alumni_memberships where membership_id = '42400000-0000-4000-8000-000000000001'),
  false,
  'peer cannot opt another graduate into the directory'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"42000000-0000-4000-8000-000000000003","role":"authenticated"}';
select is(
  (select count(*) from public.reward_items where id = '42800000-0000-4000-8000-000000000001'),
  0::bigint,
  'unconfirmed sponsored benefit remains invisible/disabled to graduate'
);

-- 7. Early exit creates no alumni membership and no mentor powers
reset role;
select set_config('app.status_reason', 'Synthetic early exit', true);
update public.cohort_memberships set status = 'exited' where id = '42400000-0000-4000-8000-000000000002';
select is(
  (select count(*) from public.alumni_memberships where membership_id = '42400000-0000-4000-8000-000000000002'),
  0::bigint,
  'early exit does not create an alumni membership'
);

select * from finish();
rollback;
