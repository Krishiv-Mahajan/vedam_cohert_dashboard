-- First-merge bonus on a coauthored pull request.
--
-- Run against a database with every migration applied:
--
--   psql "$DATABASE_URL" -f supabase/tests/policy/award_primary_author_bonus.sql
--
-- One transaction, rolled back. The fixtures are the same shape the award tests
-- use: two students, one verified repository, two merged pull requests.
--
--   PR 1  student one is the author, student two a coauthor
--   PR 2  student two is the author
--
-- With the bonus reserved for the primary author (coauthors_eligible false):
-- PR 1 pays student one, records nothing for student two, and PR 2 then pays
-- student two, because being a coauthor did not consume their own first merge.

begin;

create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'verifier@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'scorer@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local');

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
select u, r::public.app_role, 'global', s, 'fixture',
       '00000000-0000-0000-0000-0000000000a3', 'active',
       case when u = '00000000-0000-0000-0000-0000000000a1'::uuid
            then '00000000-0000-0000-0000-0000000000a2'::uuid
            else '00000000-0000-0000-0000-0000000000a1'::uuid end,
       now()
from (values
  ('00000000-0000-0000-0000-0000000000a1'::uuid, 'governance', false),
  ('00000000-0000-0000-0000-0000000000a3'::uuid, 'platform_admin', false),
  ('00000000-0000-0000-0000-0000000000c1'::uuid, 'verification_lead', false),
  ('00000000-0000-0000-0000-0000000000c2'::uuid, 'scorer', false)
) g(u, r, s);

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent'),
  ('10000000-0000-0000-0000-000000000002', 'quality_rubric', 'Quality rubric'),
  ('10000000-0000-0000-0000-000000000003', 'contribution_awards', 'Contribution awards'),
  ('10000000-0000-0000-0000-000000000004', 'integrations', 'Integrations');

-- The awards policy as the council's decision leaves it: the whole tier table
-- carried forward, B1 at 150 XP with its VC value intact, and the bonus
-- reserved for the primary author.
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 1, 'approved',
   '{"criteria": [{"key": "c1", "max": 30}, {"key": "c2", "max": 25}, {"key": "c3", "max": 20},
                  {"key": "c4", "max": 15}, {"key": "c5", "max": 10}], "pass_threshold": 75}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 1, 'approved',
   '{"tiers": {"B1": {"xp": 150, "vc": 10}, "B2": {"xp": 200, "vc": 20}, "B3": {"xp": 300, "vc": 30},
                "B4": {"xp": 400, "vc": 40}},
     "first_merge_bonus": {"vc": 50, "once_per_member": true, "primary_author_only": true, "coauthors_eligible": false}}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour');

update public.policy_decisions
set status = 'resolved', resolved_by_version_id = '11000000-0000-0000-0000-000000000003',
    resolved_by = '00000000-0000-0000-0000-0000000000a1', resolved_at = now()
where code in ('D01', 'D06', 'D05', 'D08');

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[]);

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
                                 consent_given_at, decided_by, decided_at) values
  ('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a1', now()),
  ('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a1', now());

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '2 days'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 1, now() - interval '2 days');

insert into public.github_accounts (user_id, github_user_id, login) values
  ('00000000-0000-0000-0000-0000000000b1', 1001, 'student-one'),
  ('00000000-0000-0000-0000-0000000000b2', 1002, 'student-two');

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('30000000-0000-0000-0000-000000000001', 5001, 'vedam/example', 'https://github.com/vedam/example');

insert into public.repository_classifications (repository_id, category, effective_period, reason, decided_by) values
  ('30000000-0000-0000-0000-000000000001', 'verified', tstzrange(now() - interval '1 minute', null),
   'verified by panel', '00000000-0000-0000-0000-0000000000a1');

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id,
                                  state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 9001, 1, 'Shared fix',
   'https://github.com/vedam/example/pull/1', 1001, 'merged', now() - interval '10 seconds', now() - interval '10 seconds'),
  ('31000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 9002, 2, 'Second fix',
   'https://github.com/vedam/example/pull/2', 1002, 'merged', now() - interval '5 seconds', now() - interval '5 seconds');

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status) values
  ('32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted'),
  ('32000000-0000-0000-0000-000000000002', '31000000-0000-0000-0000-000000000002',
   '23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'submitted');

-- The claim trigger adds the claimant as an author. Student two is added to the
-- first claim as a coauthor, which is what makes that pull request coauthored.
insert into public.contribution_claim_authors (claim_id, user_id, github_account_id, role)
select '32000000-0000-0000-0000-000000000001', g.user_id, g.id, 'coauthor'::public.claim_author_role
from public.github_accounts g where g.user_id = '00000000-0000-0000-0000-0000000000b2';

-- Evidence checks and one independent passing review per claim, as the verifier
-- and the assigned scorer.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

insert into public.claim_evidence_checks (claim_id, check_type, result, checked_by)
select c.claim_id, t::public.evidence_check_type, 'pass', '00000000-0000-0000-0000-0000000000c1'
from (values ('32000000-0000-0000-0000-000000000001'::uuid), ('32000000-0000-0000-0000-000000000002'::uuid)) as c(claim_id)
cross join unnest(array['membership', 'merge', 'repository_eligibility', 'authenticity', 'duplicate']) t;

select public.assign_claim_reviewer('32000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-0000000000c2', 'primary');
select public.assign_claim_reviewer('32000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-0000000000c2', 'primary');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}';

select public.submit_claim_review(
  (select id from public.claim_reviewer_assignments
    where reviewer_id = '00000000-0000-0000-0000-0000000000c2'
      and claim_id = '32000000-0000-0000-0000-000000000001'),
  '{"c1": {"score": 25, "reason": "x"}, "c2": {"score": 20, "reason": "x"}, "c3": {"score": 15, "reason": "x"},
    "c4": {"score": 12, "reason": "x"}, "c5": {"score": 8, "reason": "x"}}',
  'recommend_award', 'solid fix with tests', 'B1');

select public.submit_claim_review(
  (select id from public.claim_reviewer_assignments
    where reviewer_id = '00000000-0000-0000-0000-0000000000c2'
      and claim_id = '32000000-0000-0000-0000-000000000002'),
  '{"c1": {"score": 25, "reason": "x"}, "c2": {"score": 20, "reason": "x"}, "c3": {"score": 15, "reason": "x"},
    "c4": {"score": 12, "reason": "x"}, "c5": {"score": 8, "reason": "x"}}',
  'recommend_award', 'solid fix with tests', 'B1');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000001', 'approved',
  'meets the rubric', 'Approved at B1', 'req-b1-coauthored', 'B1');
select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000002', 'approved',
  'meets the rubric', 'Approved at B1', 'req-b1-second', 'B1');

reset role;

do $$
declare
  v_bonus_one integer;
  v_bonus_two integer;
begin
  if (select total_xp from public.contribution_awards where claim_id = '32000000-0000-0000-0000-000000000001') <> 150 then
    perform ok(false, 'Test 1 failed: B1 did not pay 150 XP'); return;
  end if;
  if (select total_vc from public.contribution_awards where claim_id = '32000000-0000-0000-0000-000000000001') <> 10 then
    perform ok(false, 'Test 1 failed: B1 did not pay its VC value from the approved policy'); return;
  end if;
  perform ok(true, 'a B1 award pays the approved XP and VC values');

  select coalesce(sum(v.amount), 0) into v_bonus_one
  from public.vc_transactions v join public.wallets w on w.id = v.wallet_id
  where w.user_id = '00000000-0000-0000-0000-0000000000b1' and v.kind = 'first_merge_bonus';
  if v_bonus_one <> 50 then
    perform ok(false, format('Test 2 failed: the primary author of a coauthored PR received % VC in bonuses',  v_bonus_one)); return;
  end if;
  perform ok(true, 'the primary author receives the first-merge bonus on a coauthored pull request');

  if exists (select 1 from public.first_merge_bonuses where user_id = '00000000-0000-0000-0000-0000000000b2'
             and award_id = (select id from public.contribution_awards where claim_id = '32000000-0000-0000-0000-000000000001')) then
    perform ok(false, 'Test 3 failed: the coauthor was recorded against the first PR'); return;
  end if;

  select coalesce(sum(v.amount), 0) into v_bonus_two
  from public.vc_transactions v join public.wallets w on w.id = v.wallet_id
  where w.user_id = '00000000-0000-0000-0000-0000000000b2' and v.kind = 'first_merge_bonus';
  if v_bonus_two <> 50 then
    perform ok(false, format('Test 3 failed: the coauthor received % VC on their own first PR as primary author',  v_bonus_two)); return;
  end if;
  perform ok(true, 'a coauthor still qualifies for their own later first merge');

  if (select count(*) from public.first_merge_bonuses where user_id = '00000000-0000-0000-0000-0000000000b2' and status = 'granted') <> 1 then
    perform ok(false, 'Test 4 failed: the coauthor has more than one granted bonus'); return;
  end if;
  perform ok(true, 'the bonus is once per member');
end $$;

-- A later approval supersedes the awards policy. D01 keeps the version that
-- originally resolved it, so a B1 award must keep working against the version
-- in force.
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys, drafted_by)
select '11000000-0000-0000-0000-000000000006', policy_id, 2, 'draft', config, '{}',
       '00000000-0000-0000-0000-0000000000a2'
from public.policy_versions where id = '11000000-0000-0000-0000-000000000003';

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select public.approve_policy_version('11000000-0000-0000-0000-000000000006', now() - interval '30 seconds', '{}');

reset role;

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id,
                                  state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 9003, 3, 'Third fix',
   'https://github.com/vedam/example/pull/3', 1001, 'merged', now() - interval '2 seconds', now() - interval '2 seconds');

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status) values
  ('32000000-0000-0000-0000-000000000003', '31000000-0000-0000-0000-000000000003',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

insert into public.claim_evidence_checks (claim_id, check_type, result, checked_by)
select '32000000-0000-0000-0000-000000000003', t::public.evidence_check_type, 'pass',
       '00000000-0000-0000-0000-0000000000c1'
from unnest(array['membership', 'merge', 'repository_eligibility', 'authenticity', 'duplicate']) t;

select public.assign_claim_reviewer('32000000-0000-0000-0000-000000000003',
  '00000000-0000-0000-0000-0000000000c2', 'primary');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}';

select public.submit_claim_review(
  (select id from public.claim_reviewer_assignments
    where reviewer_id = '00000000-0000-0000-0000-0000000000c2'
      and claim_id = '32000000-0000-0000-0000-000000000003'),
  '{"c1": {"score": 25, "reason": "x"}, "c2": {"score": 20, "reason": "x"}, "c3": {"score": 15, "reason": "x"},
    "c4": {"score": 12, "reason": "x"}, "c5": {"score": 8, "reason": "x"}}',
  'recommend_award', 'solid fix with tests', 'B1');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000003', 'approved',
  'meets the rubric', 'Approved at B1', 'req-b1-superseded', 'B1');

reset role;

do $$
declare
  v_xp integer;
  v_vc integer;
begin
  select total_xp, total_vc into v_xp, v_vc
  from public.contribution_awards where claim_id = '32000000-0000-0000-0000-000000000003';

  if v_xp is null then
    perform ok(false, 'Test 5 failed: a B1 award did not issue after the awards policy was superseded'); return;
  end if;
  if v_xp <> 150 or v_vc <> 10 then
    perform ok(false, format('Test 5 failed: the superseded policy paid % XP and % VC',  v_xp, v_vc)); return;
  end if;
  perform ok(true, 'a B1 award still issues after the awards policy is superseded');
end $$;

-- A single-author claim whose awards policy leaves the coauthor rule unresolved,
-- with D06 still open: the bonus is the primary author's and does not depend on
-- the coauthor rule, so it must still be granted.
insert into auth.users (id, email)
values ('00000000-0000-0000-0000-0000000000b3', 'student3@test.local');

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
                                 consent_given_at, decided_by, decided_at) values
  ('22000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000b3', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a1', now());

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at) values
  ('23000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b3', '22000000-0000-0000-0000-000000000003', 1, now() - interval '2 days');

insert into public.github_accounts (user_id, github_user_id, login) values
  ('00000000-0000-0000-0000-0000000000b3', 1003, 'student-three');

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id,
                                  state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000004', '30000000-0000-0000-0000-000000000001', 9004, 4, 'Solo fix',
   'https://github.com/vedam/example/pull/4', 1003, 'merged', now() - interval '1 second', now() - interval '1 second');

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status) values
  ('32000000-0000-0000-0000-000000000004', '31000000-0000-0000-0000-000000000004',
   '23000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'submitted');

-- The awards policy in force from here leaves the coauthor rule unresolved.
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys, drafted_by)
select '11000000-0000-0000-0000-000000000007', policy_id, 3, 'draft',
       (config - 'first_merge_bonus') || jsonb_build_object(
         'first_merge_bonus',
         (config -> 'first_merge_bonus') - 'coauthors_eligible'
       ),
       '{first_merge_bonus.coauthors_eligible}',
       '00000000-0000-0000-0000-0000000000a2'
from public.policy_versions where id = '11000000-0000-0000-0000-000000000006';

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select public.approve_policy_version('11000000-0000-0000-0000-000000000007', now(), '{}');

reset role;

update public.policy_decisions set status = 'open', resolved_by_version_id = null,
  resolved_by = null, resolved_at = null
where code = 'D06';

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

insert into public.claim_evidence_checks (claim_id, check_type, result, checked_by)
select '32000000-0000-0000-0000-000000000004', t::public.evidence_check_type, 'pass',
       '00000000-0000-0000-0000-0000000000c1'
from unnest(array['membership', 'merge', 'repository_eligibility', 'authenticity', 'duplicate']) t;

select public.assign_claim_reviewer('32000000-0000-0000-0000-000000000004',
  '00000000-0000-0000-0000-0000000000c2', 'primary');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}';

select public.submit_claim_review(
  (select id from public.claim_reviewer_assignments
    where reviewer_id = '00000000-0000-0000-0000-0000000000c2'
      and claim_id = '32000000-0000-0000-0000-000000000004'),
  '{"c1": {"score": 25, "reason": "x"}, "c2": {"score": 20, "reason": "x"}, "c3": {"score": 15, "reason": "x"},
    "c4": {"score": 12, "reason": "x"}, "c5": {"score": 8, "reason": "x"}}',
  'recommend_award', 'solid fix with tests', 'B1');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000004', 'approved',
  'meets the rubric', 'Approved at B1', 'req-b1-single-author', 'B1');

reset role;

do $$
declare
  v_bonus integer;
  v_status public.bonus_status;
begin
  select coalesce(sum(v.amount), 0) into v_bonus
  from public.vc_transactions v join public.wallets w on w.id = v.wallet_id
  where w.user_id = '00000000-0000-0000-0000-0000000000b3' and v.kind = 'first_merge_bonus';

  select status into v_status
  from public.first_merge_bonuses b join public.profiles p on p.id = b.user_id
  where b.user_id = '00000000-0000-0000-0000-0000000000b3';

  if v_status is distinct from 'granted' or v_bonus <> 50 then
    perform ok(false, format('Test 6 failed: a single-author claim got %% VC with status %s while the coauthor rule was unresolved',  v_bonus, coalesce(v_status::text, 'no row'))); return;
  end if;
  perform ok(true, 'a single-author claim still earns the bonus while the coauthor rule is unresolved and D06 is open');
end $$;

select * from finish();

rollback;
