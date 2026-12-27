-- F16 changed appeal decisions apply their award correction atomically.
-- Fixtures exist only within this rollback transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- FIXTURE ONLY. Rollback transaction or disposable database; never a seed.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000046a1', 'gov1-46@test.local'),
  ('00000000-0000-0000-0000-0000000046a2', 'gov2-46@test.local'),
  ('00000000-0000-0000-0000-0000000046d1', 'verifier-46@test.local'),
  ('00000000-0000-0000-0000-0000000046e1', 'panelist-46@test.local'),
  ('00000000-0000-0000-0000-0000000046b1', 'student1-46@test.local')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000046a1', 'governance', 'global', false, 'fixture',
   '00000000-0000-0000-0000-0000000046d1', 'active', '00000000-0000-0000-0000-0000000046a2', now()),
  ('00000000-0000-0000-0000-0000000046d1', 'verification_lead', 'global', false, 'fixture',
   '00000000-0000-0000-0000-0000000046a1', 'active', '00000000-0000-0000-0000-0000000046a2', now()),
  ('00000000-0000-0000-0000-0000000046e1', 'appeals_panel', 'global', false, 'fixture',
   '00000000-0000-0000-0000-0000000046a1', 'active', '00000000-0000-0000-0000-0000000046a2', now())
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('46000000-0000-0000-0000-000000000001', 'consent', 'Consent'),
  ('46000000-0000-0000-0000-000000000002', 'contribution_awards', 'Contribution awards')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from)
select '46100000-0000-0000-0000-000000000001', p.id, 1, 'approved', '{}'::jsonb, '{}',
       '00000000-0000-0000-0000-0000000046a1', '00000000-0000-0000-0000-0000000046a2', now(), now() - interval '1 hour'
from public.policies p where p.key = 'consent'
on conflict (id) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from)
select '46100000-0000-0000-0000-000000000002', p.id, 1, 'approved',
       '{"tiers":{"B2":{"xp":150,"vc":35},"B3":{"xp":300,"vc":70}}}'::jsonb, '{}',
       '00000000-0000-0000-0000-0000000046a1', '00000000-0000-0000-0000-0000000046a2', now(), now() - interval '1 hour'
from public.policies p where p.key = 'contribution_awards'
on conflict (id) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from)
select '46100000-0000-0000-0000-000000000003', p.id, 1, 'approved',
       '{"filing_window_days": 14}'::jsonb, '{}',
       '00000000-0000-0000-0000-0000000046a1', '00000000-0000-0000-0000-0000000046a2', now(), now() - interval '1 hour'
from public.policies p where p.key = 'contribution_appeals'
on conflict (id) do nothing;

-- Ensure D01 is open (unresolved) so the B1 rollback test always exercises the gate.
update public.policy_decisions
set status = 'open',
    resolved_by_version_id = null,
    resolved_by = null,
    resolved_at = null
where code = 'D01';

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '46100000-0000-0000-0000-000000000001',
    resolved_by = '00000000-0000-0000-0000-0000000046a1',
    resolved_at = now()
where code = 'D08';

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('46200000-0000-0000-0000-000000000001', 'C46', 'Cohort 46', 1, array[1, 2]::smallint[])
on conflict (id) do nothing;

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
                                 consent_given_at, decided_by, decided_at) values
  ('46220000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000046b1',
   '46200000-0000-0000-0000-000000000001', 1, 'accepted', '46100000-0000-0000-0000-000000000001',
   now(), '00000000-0000-0000-0000-0000000046a1', now())
on conflict (id) do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at, status) values
  ('46230000-0000-0000-0000-000000000001', '46200000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000046b1', '46220000-0000-0000-0000-000000000001', 1, now() - interval '1 day', 'active')
on conflict (id) do nothing;

insert into public.github_accounts (id, user_id, github_user_id, login, status) values
  ('46400000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000046b1', 746000001, 'student46', 'active')
on conflict (id) do nothing;

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('46300000-0000-0000-0000-000000000001', 946000001, 'vedam/fixture-46', 'https://github.com/vedam/fixture-46')
on conflict (id) do nothing;

-- Four pull requests / claims / decisions so each scenario runs cleanly.
insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url,
                                  author_github_user_id, state, merged_at, closed_at) values
  ('46310000-0000-0000-0000-000000000001', '46300000-0000-0000-0000-000000000001', 846000001, 1,
   'PR 1 retier', 'https://github.com/vedam/fixture-46/pull/1', 746000001, 'merged', now() - interval '1 day', now() - interval '1 day'),
  ('46310000-0000-0000-0000-000000000002', '46300000-0000-0000-0000-000000000001', 846000002, 2,
   'PR 2 reverse', 'https://github.com/vedam/fixture-46/pull/2', 746000001, 'merged', now() - interval '1 day', now() - interval '1 day'),
  ('46310000-0000-0000-0000-000000000003', '46300000-0000-0000-0000-000000000001', 846000003, 3,
   'PR 3 upheld and d01', 'https://github.com/vedam/fixture-46/pull/3', 746000001, 'merged', now() - interval '1 day', now() - interval '1 day'),
  ('46310000-0000-0000-0000-000000000004', '46300000-0000-0000-0000-000000000001', 846000004, 4,
   'PR 4 declined no award', 'https://github.com/vedam/fixture-46/pull/4', 746000001, 'merged', now() - interval '1 day', now() - interval '1 day');

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status, submitted_at) values
  ('46320000-0000-0000-0000-000000000001', '46310000-0000-0000-0000-000000000001', '46230000-0000-0000-0000-000000000001', '46200000-0000-0000-0000-000000000001', 'submitted', now()),
  ('46320000-0000-0000-0000-000000000002', '46310000-0000-0000-0000-000000000002', '46230000-0000-0000-0000-000000000001', '46200000-0000-0000-0000-000000000001', 'submitted', now()),
  ('46320000-0000-0000-0000-000000000003', '46310000-0000-0000-0000-000000000003', '46230000-0000-0000-0000-000000000001', '46200000-0000-0000-0000-000000000001', 'submitted', now()),
  ('46320000-0000-0000-0000-000000000004', '46310000-0000-0000-0000-000000000004', '46230000-0000-0000-0000-000000000001', '46200000-0000-0000-0000-000000000001', 'submitted', now());

update public.contribution_claims set status = 'approved'
where id in (
  '46320000-0000-0000-0000-000000000001',
  '46320000-0000-0000-0000-000000000002',
  '46320000-0000-0000-0000-000000000003'
);
update public.contribution_claims set status = 'declined'
where id = '46320000-0000-0000-0000-000000000004';

insert into public.claim_decisions (id, claim_id, decision, tier, policy_version_id, decided_by, rationale, safe_explanation) values
  ('46330000-0000-0000-0000-000000000001', '46320000-0000-0000-0000-000000000001', 'approved', 'B2', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1', 'r', 'e'),
  ('46330000-0000-0000-0000-000000000002', '46320000-0000-0000-0000-000000000002', 'approved', 'B2', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1', 'r', 'e'),
  ('46330000-0000-0000-0000-000000000003', '46320000-0000-0000-0000-000000000003', 'approved', 'B2', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1', 'r', 'e'),
  ('46330000-0000-0000-0000-000000000004', '46320000-0000-0000-0000-000000000004', 'declined', null, '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1', 'r', 'e');

insert into public.contribution_claim_authors (claim_id, user_id, github_account_id, role, verified_by, verified_at) values
  ('46320000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000046b1', '46400000-0000-0000-0000-000000000001', 'author', '00000000-0000-0000-0000-0000000046d1', now()),
  ('46320000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046b1', '46400000-0000-0000-0000-000000000001', 'author', '00000000-0000-0000-0000-0000000046d1', now()),
  ('46320000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000046b1', '46400000-0000-0000-0000-000000000001', 'author', '00000000-0000-0000-0000-0000000046d1', now())
on conflict do nothing;

insert into public.contribution_awards (id, claim_id, pull_request_id, claim_decision_id, tier, policy_version_id,
                                        total_xp, total_vc, issued_by) values
  ('46340000-0000-0000-0000-000000000001', '46320000-0000-0000-0000-000000000001', '46310000-0000-0000-0000-000000000001', '46330000-0000-0000-0000-000000000001', 'B2', '46100000-0000-0000-0000-000000000002', 150, 35, '00000000-0000-0000-0000-0000000046d1'),
  ('46340000-0000-0000-0000-000000000002', '46320000-0000-0000-0000-000000000002', '46310000-0000-0000-0000-000000000002', '46330000-0000-0000-0000-000000000002', 'B2', '46100000-0000-0000-0000-000000000002', 150, 35, '00000000-0000-0000-0000-0000000046d1'),
  ('46340000-0000-0000-0000-000000000003', '46320000-0000-0000-0000-000000000003', '46310000-0000-0000-0000-000000000003', '46330000-0000-0000-0000-000000000003', 'B2', '46100000-0000-0000-0000-000000000002', 150, 35, '00000000-0000-0000-0000-0000000046d1');

insert into public.contribution_award_shares (award_id, user_id, share_bps, xp_amount, vc_amount) values
  ('46340000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000046b1', 10000, 150, 35),
  ('46340000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046b1', 10000, 150, 35),
  ('46340000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000046b1', 10000, 150, 35);

insert into public.xp_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by) values
  (private.ensure_wallet('00000000-0000-0000-0000-0000000046b1'), 150, 'contribution_award', '46340000-0000-0000-0000-000000000001', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1'),
  (private.ensure_wallet('00000000-0000-0000-0000-0000000046b1'), 150, 'contribution_award', '46340000-0000-0000-0000-000000000002', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1'),
  (private.ensure_wallet('00000000-0000-0000-0000-0000000046b1'), 150, 'contribution_award', '46340000-0000-0000-0000-000000000003', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1');

insert into public.vc_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by) values
  (private.ensure_wallet('00000000-0000-0000-0000-0000000046b1'), 35, 'contribution_award', '46340000-0000-0000-0000-000000000001', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1'),
  (private.ensure_wallet('00000000-0000-0000-0000-0000000046b1'), 35, 'contribution_award', '46340000-0000-0000-0000-000000000002', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1'),
  (private.ensure_wallet('00000000-0000-0000-0000-0000000046b1'), 35, 'contribution_award', '46340000-0000-0000-0000-000000000003', '46100000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046d1');

insert into public.appeals (id, claim_id, claim_decision_id, appellant_id, grounds, status, submitted_at, acknowledged_at, acknowledged_by) values
  ('46500000-0000-0000-0000-000000000001', '46320000-0000-0000-0000-000000000001', '46330000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000046b1', 'should be B3', 'under_review', now(), now(), '00000000-0000-0000-0000-0000000046a1'),
  ('46500000-0000-0000-0000-000000000002', '46320000-0000-0000-0000-000000000002', '46330000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046b1', 'should be reversed', 'under_review', now(), now(), '00000000-0000-0000-0000-0000000046a1'),
  ('46500000-0000-0000-0000-000000000003', '46320000-0000-0000-0000-000000000003', '46330000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000046b1', 'upheld test', 'under_review', now(), now(), '00000000-0000-0000-0000-0000000046a1'),
  ('46500000-0000-0000-0000-000000000004', '46320000-0000-0000-0000-000000000004', '46330000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000046b1', 'declined claim appeal', 'under_review', now(), now(), '00000000-0000-0000-0000-0000000046a1')
on conflict do nothing;

-- Assign independent appeals_panel-only user to appeals 1-4.
insert into public.appeal_panel_assignments (appeal_id, panelist_id, assigned_by) values
  ('46500000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000046e1', '00000000-0000-0000-0000-0000000046a1'),
  ('46500000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000046e1', '00000000-0000-0000-0000-0000000046a1'),
  ('46500000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000046e1', '00000000-0000-0000-0000-0000000046a1'),
  ('46500000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000046e1', '00000000-0000-0000-0000-0000000046a1');

-- 1. appeals_panel-only user deciding 'changed' with B3 writes award correction and updates ledger.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000046e1", "role": "authenticated"}';

select lives_ok(
  $$ select public.decide_appeal('46500000-0000-0000-0000-000000000001', 'changed', 'Scope met B3', 'Re-credit at B3', 'B3') $$,
  'appeals_panel-only user can decide changed with new tier B3'
);

-- 2. appeals_panel deciding 'changed' with null tier reverses the award to 0 XP / 0 VC.
select lives_ok(
  $$ select public.decide_appeal('46500000-0000-0000-0000-000000000002', 'changed', 'Not eligible', 'Reverse award', null) $$,
  'appeals_panel-only user can decide changed with null tier to reverse award'
);

-- 3. Re-calling correct_contribution_award with already-applied decision id throws.
select throws_ok(
  $$ select public.correct_contribution_award(
       '46340000-0000-0000-0000-000000000001',
       'duplicate retry',
       (select id from public.appeal_decisions where appeal_id = '46500000-0000-0000-0000-000000000001'),
       'B3'
     ) $$,
  null,
  null,
  're-applying an already-applied appeal decision throws'
);

-- 4. appeals_panel user calling correct_contribution_award without a changed decision throws 42501.
select throws_ok(
  $$ select public.correct_contribution_award('46340000-0000-0000-0000-000000000003', 'manual attempt', null, 'B3') $$,
  '42501',
  null,
  'appeals_panel user cannot manually correct an award without a changed appeal decision'
);

-- 5. upheld with non-null tier throws 22023; upheld with null tier succeeds.
select throws_ok(
  $$ select public.decide_appeal('46500000-0000-0000-0000-000000000003', 'upheld', 'Stands', null, 'B3') $$,
  '22023',
  null,
  'upheld decision rejects non-null p_new_tier'
);

-- 6. B1 when D01 is unresolved rolls back atomically.
select throws_ok(
  $$ select public.decide_appeal('46500000-0000-0000-0000-000000000003', 'changed', 'Change to B1', 'Retier B1', 'B1') $$,
  null,
  null,
  'changed decision to B1 throws while D01 is unresolved'
);

-- Now uphold appeal 3 cleanly.
select lives_ok(
  $$ select public.decide_appeal('46500000-0000-0000-0000-000000000003', 'upheld', 'Original decision stands', null, null) $$,
  'upheld decision succeeds with null tier after B1 rollback'
);

-- 7. Declined claim (no award): non-null tier throws; null tier succeeds.
select throws_ok(
  $$ select public.decide_appeal('46500000-0000-0000-0000-000000000004', 'changed', 'No award yet', 'Retier', 'B2') $$,
  null,
  null,
  'changed decision with new tier on claim with no award throws'
);

select lives_ok(
  $$ select public.decide_appeal('46500000-0000-0000-0000-000000000004', 'changed', 'Overturned decline', 'Approve separately', null) $$,
  'changed decision with null tier on declined claim succeeds'
);

reset role;

-- Verify ledger & correction effects.
select is(
  (select count(*)::integer from public.award_corrections
   where award_id = '46340000-0000-0000-0000-000000000001'
     and appeal_decision_id = (select id from public.appeal_decisions where appeal_id = '46500000-0000-0000-0000-000000000001')
     and new_tier = 'B3'),
  1,
  'changed B3 decision created linked award_corrections row'
);

select results_eq(
  $$ select
       (select sum(amount)::integer from public.xp_transactions
        where award_id = '46340000-0000-0000-0000-000000000001'
           or reverses_transaction_id in (select id from public.xp_transactions where award_id = '46340000-0000-0000-0000-000000000001')),
       (select sum(amount)::integer from public.vc_transactions
        where award_id = '46340000-0000-0000-0000-000000000001'
           or reverses_transaction_id in (select id from public.vc_transactions where award_id = '46340000-0000-0000-0000-000000000001')) $$,
  $$ values (300, 70) $$,
  'PR 1 wallet ledger matches B3 after reversal and re-credit'
);

select results_eq(
  $$ select
       (select sum(amount)::integer from public.xp_transactions
        where award_id = '46340000-0000-0000-0000-000000000002'
           or reverses_transaction_id in (select id from public.xp_transactions where award_id = '46340000-0000-0000-0000-000000000002')),
       (select sum(amount)::integer from public.vc_transactions
        where award_id = '46340000-0000-0000-0000-000000000002'
           or reverses_transaction_id in (select id from public.vc_transactions where award_id = '46340000-0000-0000-0000-000000000002')) $$,
  $$ values (0, 0) $$,
  'PR 2 wallet ledger nets to 0 XP / 0 VC after reverse-only changed decision'
);

select is(
  (select count(*)::integer from public.award_corrections
   where award_id = '46340000-0000-0000-0000-000000000003'),
  0,
  'upheld decision and rolled-back B1 attempt wrote no award_corrections row'
);

select * from finish();
rollback;
