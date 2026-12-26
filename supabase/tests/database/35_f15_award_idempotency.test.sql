-- F15 award issuance: one award per pull request under retries, co-author shares
-- that total exactly one award, and a first-merge bonus that is granted once per
-- member. Fixtures exist only within this rollback transaction.
--
-- The numbers are the live contribution_awards configuration: B2 pays 200 XP and
-- 20 VC, and the first-merge bonus is 50 VC with co-authors not eligible.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- FIXTURE ONLY. Rollback transaction or disposable database; never a seed.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'author@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'coauthor@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'scorer@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'lead@test.local')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
select u, r::public.app_role, 'global', false, 'fixture',
       '00000000-0000-0000-0000-0000000000a1', 'active',
       '00000000-0000-0000-0000-0000000000a2', now()
from (values
  ('00000000-0000-0000-0000-0000000000a1'::uuid, 'governance'),
  ('00000000-0000-0000-0000-0000000000c1'::uuid, 'scorer'),
  ('00000000-0000-0000-0000-0000000000d1'::uuid, 'verification_lead')
) g(u, r)
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent'),
  ('10000000-0000-0000-0000-000000000002', 'quality_rubric', 'Quality rubric'),
  ('10000000-0000-0000-0000-000000000003', 'contribution_awards', 'Contribution awards')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 1, 'approved',
   '{"criteria": [{"key": "c1", "max": 100}], "pass_threshold": 75}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 1, 'approved',
   '{"tiers": {"B1": {"xp": 100, "vc": 10}, "B2": {"xp": 200, "vc": 20},
               "B3": {"xp": 300, "vc": 30}, "B4": {"xp": 400, "vc": 40}},
     "first_merge_bonus": {"vc": 50, "coauthors_eligible": false}}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour')
on conflict (id) do nothing;

-- The bonus rule is a decision, so the fixture records D06 as resolved by the
-- awards version the way a governance approval would. The policy says co-authors
-- are not eligible for it.
update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-0000-0000-000000000003',
    resolved_by = '00000000-0000-0000-0000-0000000000a1',
    resolved_at = now()
where code = 'D06';

-- Linking a GitHub account is gated on D08, so the fixture resolves it the way
-- a governance approval would.
update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-0000-0000-000000000001',
    resolved_by = '00000000-0000-0000-0000-0000000000a1',
    resolved_at = now()
where code = 'D08';

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[])
on conflict (id) do nothing;

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
                                 consent_given_at, decided_by, decided_at) values
  ('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1',
   '20000000-0000-0000-0000-000000000001', 1, 'accepted', '11000000-0000-0000-0000-000000000001',
   now(), '00000000-0000-0000-0000-0000000000a1', now()),
  ('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2',
   '20000000-0000-0000-0000-000000000001', 1, 'accepted', '11000000-0000-0000-0000-000000000001',
   now(), '00000000-0000-0000-0000-0000000000a1', now())
on conflict (id) do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at, status) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '10 days', 'active'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 1, now() - interval '10 days', 'active')
on conflict (id) do nothing;

insert into public.github_accounts (id, user_id, github_user_id, login, status) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 700000001, 'author', 'active'),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', 700000002, 'coauthor', 'active')
on conflict (id) do nothing;

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('30000000-0000-0000-0000-000000000001', 900000001, 'vedam/fixture', 'https://github.com/vedam/fixture')
on conflict (id) do nothing;

insert into public.repository_classifications (id, repository_id, category, effective_period, reason, decided_by) values
  ('35000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'verified',
   tstzrange(now(), null), 'fixture', '00000000-0000-0000-0000-0000000000a1')
on conflict (id) do nothing;

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url,
                                  author_github_user_id, state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 800000001, 1,
   'Fixture PR', 'https://github.com/vedam/fixture/pull/1', 700000001, 'merged',
   now(), now())
on conflict (id) do nothing;

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status, submitted_at) values
  ('32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted', now())
on conflict (id) do nothing;

-- A claim opens as submitted and moves into review; the award follows the review.
update public.contribution_claims set status = 'in_review'
where id = '32000000-0000-0000-0000-000000000001';

insert into public.contribution_claim_authors (claim_id, user_id, github_account_id, role, verified_by, verified_at) values
  ('32000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1',
   '40000000-0000-0000-0000-000000000001', 'author', '00000000-0000-0000-0000-0000000000d1', now()),
  ('32000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2',
   '40000000-0000-0000-0000-000000000002', 'coauthor', '00000000-0000-0000-0000-0000000000d1', now())
on conflict do nothing;

insert into public.claim_evidence_checks (claim_id, check_type, result, checked_by)
select '32000000-0000-0000-0000-000000000001', t, 'pass', '00000000-0000-0000-0000-0000000000d1'
from unnest(array['membership', 'merge', 'repository_eligibility', 'authenticity', 'duplicate']::public.evidence_check_type[]) t;

insert into public.claim_reviewer_assignments (id, claim_id, reviewer_id, review_kind, assigned_by) values
  ('36000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000c1', 'independent', '00000000-0000-0000-0000-0000000000d1')
on conflict (id) do nothing;

insert into public.claim_reviews (id, claim_id, assignment_id, reviewer_id, review_kind, policy_version_id,
                                  total_score, pass_threshold, passed, recommendation, recommended_tier, rationale) values
  ('37000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001',
   '36000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', 'independent',
   '11000000-0000-0000-0000-000000000002', 90, 75, true, 'recommend_award', 'B2', 'fixture review')
on conflict (id) do nothing;

-- The approval itself, as the verification lead for this cohort.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';

create temp table first_award as
select public.finalize_contribution_claim(
  '32000000-0000-0000-0000-000000000001', 'approved', 'fixture rationale', 'fixture explanation',
  'req-1', 'B2', '{"00000000-0000-0000-0000-0000000000b1": 7500, "00000000-0000-0000-0000-0000000000b2": 2500}'::jsonb
) as award_id;

select isnt(
  (select award_id from first_award), null,
  'an approval with a valid review issues one award'
);

-- A retry, which is what a double-clicked button or a retried worker looks like.
select is(
  public.finalize_contribution_claim(
    '32000000-0000-0000-0000-000000000001', 'approved', 'fixture rationale', 'fixture explanation',
    'req-2', 'B2', '{"00000000-0000-0000-0000-0000000000b1": 7500, "00000000-0000-0000-0000-0000000000b2": 2500}'::jsonb
  ),
  (select award_id from first_award),
  'a retried approval returns the award it already issued instead of issuing a second'
);

reset role;

select is(
  (select count(*)::integer from public.contribution_awards
    where claim_id = '32000000-0000-0000-0000-000000000001'),
  1,
  'one pull request holds exactly one award after a retry'
);

select is(
  (select count(*)::integer from public.claim_decisions
    where claim_id = '32000000-0000-0000-0000-000000000001' and decision = 'approved'),
  1,
  'a retry does not append a second approval decision'
);

-- The shares are the tier, divided once: 200 XP and 20 VC across both authors.
select is(
  (select sum(share_bps)::integer from public.contribution_award_shares
    where award_id = (select award_id from first_award)),
  10000,
  'the shares total one hundred percent of the award'
);

select is(
  (select sum(xp_amount)::integer from public.contribution_award_shares
    where award_id = (select award_id from first_award)),
  200,
  'the shares carry exactly the tier XP once, not once per author'
);

select is(
  (select sum(vc_amount)::integer from public.contribution_award_shares
    where award_id = (select award_id from first_award)),
  20,
  'the shares carry exactly the tier VC once, with the remainder kept inside the award'
);

select is(
  (select coalesce(sum(t.amount), 0)::integer from public.vc_transactions t
    join public.wallets w on w.id = t.wallet_id
    where w.user_id = '00000000-0000-0000-0000-0000000000b2'
      and t.kind = 'contribution_award'),
  5,
  'the co-author is credited their quarter of the VC share'
);

-- First-merge bonus: 50 VC, once per member, and only for the primary author
-- while the policy says co-authors are not eligible.
select is(
  (select coalesce(sum(t.amount), 0)::integer from public.vc_transactions t
    join public.wallets w on w.id = t.wallet_id
    where w.user_id = '00000000-0000-0000-0000-0000000000b1'
      and t.kind = 'first_merge_bonus'),
  50,
  'the first-merge bonus is paid once, to the primary author, at the live 50 VC'
);

select is(
  (select coalesce(sum(t.amount), 0)::integer from public.vc_transactions t
    join public.wallets w on w.id = t.wallet_id
    where w.user_id = '00000000-0000-0000-0000-0000000000b2'
      and t.kind = 'first_merge_bonus'),
  0,
  'the co-author takes no first-merge bonus while the policy says they are not eligible'
);

reset role;

select * from finish();
rollback;
