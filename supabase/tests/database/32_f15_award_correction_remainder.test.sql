-- F15 correction re-credits the tier exactly. Fixtures exist only within this rollback transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

-- FIXTURE ONLY. Rollback transaction or disposable database; never a seed.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'verifier@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
select u, r::public.app_role, 'global', false, 'fixture',
       '00000000-0000-0000-0000-0000000000a1', 'active',
       '00000000-0000-0000-0000-0000000000a2', now()
from (values ('00000000-0000-0000-0000-0000000000d1'::uuid, 'verification_lead')) g(u, r)
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent'),
  ('10000000-0000-0000-0000-000000000002', 'contribution_awards', 'Contribution awards')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 1, 'approved',
   '{"tiers":{"B2":{"xp":150,"vc":35}}}'::jsonb, '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour')
on conflict (id) do nothing;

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
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '1 day', 'active'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 1, now() - interval '1 day', 'active')
on conflict (id) do nothing;

insert into public.github_accounts (id, user_id, github_user_id, login, status) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 700000001, 'student1', 'active'),
  ('40000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', 700000002, 'student2', 'active')
on conflict (id) do nothing;

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('30000000-0000-0000-0000-000000000001', 900000001, 'vedam/fixture', 'https://github.com/vedam/fixture')
on conflict (id) do nothing;

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url,
                                  author_github_user_id, state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 800000001, 1,
   'Fixture PR', 'https://github.com/vedam/fixture/pull/1', 700000001, 'merged',
   now() - interval '1 day', now() - interval '1 day')
on conflict (id) do nothing;

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status, submitted_at) values
  ('32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted', now())
on conflict (id) do nothing;

-- A claim is opened before it is decided; the award below is what follows it.
update public.contribution_claims set status = 'approved'
where id = '32000000-0000-0000-0000-000000000001';

insert into public.claim_decisions (id, claim_id, decision, tier, policy_version_id, decided_by, rationale, safe_explanation) values
  ('33000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001', 'approved', 'B2',
   '11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d1',
   'Fixture rationale', 'Fixture explanation')
on conflict (id) do nothing;

insert into public.contribution_claim_authors (claim_id, user_id, github_account_id, role, verified_by, verified_at) values
  ('32000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1',
   '40000000-0000-0000-0000-000000000001', 'author', '00000000-0000-0000-0000-0000000000d1', now()),
  ('32000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2',
   '40000000-0000-0000-0000-000000000002', 'coauthor', '00000000-0000-0000-0000-0000000000d1', now())
on conflict do nothing;

insert into public.contribution_awards (id, claim_id, pull_request_id, claim_decision_id, tier, policy_version_id,
                                        total_xp, total_vc, issued_by) values
  ('34000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001',
   '31000000-0000-0000-0000-000000000001', '33000000-0000-0000-0000-000000000001', 'B2',
   '11000000-0000-0000-0000-000000000002', 150, 35, '00000000-0000-0000-0000-0000000000d1')
on conflict (id) do nothing;

insert into public.contribution_award_shares (award_id, user_id, share_bps, xp_amount, vc_amount) values
  ('34000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', 5000, 75, 18),
  ('34000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2', 5000, 75, 17)
on conflict do nothing;

insert into public.xp_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by)
select private.ensure_wallet(u), a.xp, 'contribution_award', '34000000-0000-0000-0000-000000000001',
       '11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d1'
from (values ('00000000-0000-0000-0000-0000000000b1'::uuid, 75),
             ('00000000-0000-0000-0000-0000000000b2'::uuid, 75)) as a(u, xp);

insert into public.vc_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by)
select private.ensure_wallet(u), a.vc, 'contribution_award', '34000000-0000-0000-0000-000000000001',
       '11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000d1'
from (values ('00000000-0000-0000-0000-0000000000b1'::uuid, 18),
             ('00000000-0000-0000-0000-0000000000b2'::uuid, 17)) as a(u, vc);

-- A same-tier correction: 35 VC across two authors must come back as 35, not 34.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';
select lives_ok(
  $$ select public.correct_contribution_award('34000000-0000-0000-0000-000000000001',
       'attribution note corrected', null, 'B2') $$,
  'a same-tier correction is recorded'
);

reset role;

select is(
  (select sum(amount)::integer from public.vc_transactions
   where award_id = '34000000-0000-0000-0000-000000000001' and kind = 'award_correction'),
  35,
  'the re-credit totals the tier exactly, with no rounding loss'
);

select is(
  (select sum(amount)::integer from public.xp_transactions
   where award_id = '34000000-0000-0000-0000-000000000001' and kind = 'award_correction'),
  150,
  'the XP re-credit totals the tier exactly'
);

select is(
  (select sum(t.amount)::integer from public.vc_transactions t
   join public.wallets w on w.id = t.wallet_id
   where w.user_id = '00000000-0000-0000-0000-0000000000b1'),
  18,
  'the primary author keeps their original share, including the remainder'
);

select is(
  (select sum(t.amount)::integer from public.vc_transactions t
   join public.wallets w on w.id = t.wallet_id
   where w.user_id = '00000000-0000-0000-0000-0000000000b2'),
  17,
  'the coauthor is left exactly where they were, not a unit short'
);

select is(
  (select count(*)::integer from public.first_merge_bonuses),
  0,
  'a correction does not re-apply the first-merge bonus'
);

select * from pgtap.finish();
rollback;
