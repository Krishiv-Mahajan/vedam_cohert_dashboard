-- Contribution verification, award issuance, wallet ledgers, reservations,
-- fulfilment, corrections and appeal recusal. Policy values below are test
-- fixtures only; real values come from approved policy versions.
begin;

create extension if not exists pgtap with schema extensions;

select plan(40);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'verifier@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'scorer1@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'scorer2@test.local'),
  ('00000000-0000-0000-0000-0000000000c4', 'custodian1@test.local'),
  ('00000000-0000-0000-0000-0000000000c5', 'custodian2@test.local'),
  ('00000000-0000-0000-0000-0000000000c6', 'finance@test.local'),
  ('00000000-0000-0000-0000-0000000000c7', 'panel@test.local'),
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
  ('00000000-0000-0000-0000-0000000000c2'::uuid, 'scorer', false),
  ('00000000-0000-0000-0000-0000000000c2'::uuid, 'appeals_panel', false),
  ('00000000-0000-0000-0000-0000000000c3'::uuid, 'scorer', true),
  ('00000000-0000-0000-0000-0000000000c4'::uuid, 'rewards_custodian', false),
  ('00000000-0000-0000-0000-0000000000c5'::uuid, 'rewards_custodian', false),
  ('00000000-0000-0000-0000-0000000000c6'::uuid, 'finance_lead', false),
  ('00000000-0000-0000-0000-0000000000c7'::uuid, 'appeals_panel', false)
) g(u, r, s);

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent'),
  ('10000000-0000-0000-0000-000000000002', 'quality_rubric', 'Quality rubric'),
  ('10000000-0000-0000-0000-000000000003', 'contribution_awards', 'Contribution awards'),
  ('10000000-0000-0000-0000-000000000004', 'integrations', 'Integrations');

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 1, 'approved',
   '{"criteria": [{"key": "c1", "max": 30}, {"key": "c2", "max": 25}, {"key": "c3", "max": 20},
                  {"key": "c4", "max": 15}, {"key": "c5", "max": 10}], "pass_threshold": 75}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 1, 'approved',
   '{"tiers": {"B1": {"xp": null, "vc": 10}, "B2": {"xp": 200, "vc": 20}, "B3": {"xp": 300, "vc": 30},
                "B4": {"xp": 400, "vc": 40}}, "first_merge_bonus": {"vc": 50}}',
   array['tiers.B1.xp', 'first_merge_bonus.coauthors_eligible'],
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour'),
  ('11000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour');

-- The appeals policy itself is created by the migration; approve a version of
-- it here so the filing window has a value to read. Until a version is approved
-- the window guard refuses every filing, which is the behaviour it is meant to
-- have, so this is the fixture the appeal below needs rather than a workaround.
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from)
select '11000000-0000-0000-0000-000000000005', p.id, 1, 'approved',
       '{"filing_window_days": 14}'::jsonb, '{}',
       '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
       now(), now() - interval '1 hour'
from public.policies p
where p.key = 'contribution_appeals';

update public.policy_decisions
set status = 'resolved', resolved_by_version_id = '11000000-0000-0000-0000-000000000004',
    resolved_by = '00000000-0000-0000-0000-0000000000a1', resolved_at = now()
where code in ('D05', 'D08');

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
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '1 day'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 1, now() - interval '1 day');

insert into public.github_accounts (user_id, github_user_id, login) values
  ('00000000-0000-0000-0000-0000000000b1', 1001, 'student-one'),
  ('00000000-0000-0000-0000-0000000000b2', 1002, 'student-two');

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('30000000-0000-0000-0000-000000000001', 5001, 'vedam/example', 'https://github.com/vedam/example');

insert into public.repository_classifications (repository_id, category, effective_period, reason, decided_by) values
  ('30000000-0000-0000-0000-000000000001', 'verified', tstzrange(now() - interval '1 minute', null),
   'verified by panel', '00000000-0000-0000-0000-0000000000c1');

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id,
                                  state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 9001, 1, 'Fix bug',
   'https://github.com/vedam/example/pull/1', 1001, 'merged', now(), now()),
  ('31000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 9002, 2, 'Closed attempt',
   'https://github.com/vedam/example/pull/2', 1001, 'closed', null, now());

-- ---------------------------------------------------------------------------
-- Claims
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_like(
  $$ insert into public.contribution_claims (pull_request_id, claimant_membership_id, cohort_id, status)
     values ('31000000-0000-0000-0000-000000000002', '23000000-0000-0000-0000-000000000001',
             '20000000-0000-0000-0000-000000000001', 'submitted') $$,
  '%unmerged%',
  'a closed but unmerged pull request cannot be submitted for credit'
);

select lives_ok(
  $$ insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status)
     values ('32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001',
             '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted') $$,
  'a member submits a claim for their merged pull request'
);

select throws_ok(
  $$ insert into public.contribution_claims (pull_request_id, claimant_membership_id, cohort_id, status)
     values ('31000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001',
             '20000000-0000-0000-0000-000000000001', 'submitted') $$,
  '23505', null,
  'repeated submissions create one contribution record per pull request'
);

select throws_like(
  $$ update public.contribution_claims set status = 'approved' where id = '32000000-0000-0000-0000-000000000001' $$,
  '%Claimants cannot move%',
  'claimants cannot approve their own claim'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

insert into public.claim_evidence_checks (claim_id, check_type, result, checked_by)
select '32000000-0000-0000-0000-000000000001', t::public.evidence_check_type, 'pass', '00000000-0000-0000-0000-0000000000c1'
from unnest(array['membership', 'merge', 'repository_eligibility', 'authenticity', 'duplicate']) t;

reset role;
insert into public.conflict_declarations (user_id, subject_user_id, reason, declared_by) values
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000b1', 'sibling',
   '00000000-0000-0000-0000-0000000000c3');
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

select throws_ok(
  $$ select public.assign_claim_reviewer('32000000-0000-0000-0000-000000000001',
       '00000000-0000-0000-0000-0000000000c3', 'independent') $$,
  '42501', null,
  'a conflicted scorer cannot be assigned'
);

select lives_ok(
  $$ select public.assign_claim_reviewer('32000000-0000-0000-0000-000000000001',
       '00000000-0000-0000-0000-0000000000c2', 'primary') $$,
  'an unconflicted scorer is assigned'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c2", "role": "authenticated"}';

select throws_like(
  $$ select public.submit_claim_review(
       (select id from public.claim_reviewer_assignments where reviewer_id = '00000000-0000-0000-0000-0000000000c2'),
       '{"c1": {"score": 31, "reason": "x"}, "c2": {"score": 20, "reason": "x"}, "c3": {"score": 15, "reason": "x"},
         "c4": {"score": 10, "reason": "x"}, "c5": {"score": 5, "reason": "x"}}',
       'recommend_award', 'too generous', 'B2') $$,
  '%exceeds its maximum%',
  'a score cannot exceed its criterion maximum'
);

select lives_ok(
  $$ select public.submit_claim_review(
       (select id from public.claim_reviewer_assignments where reviewer_id = '00000000-0000-0000-0000-0000000000c2'),
       '{"c1": {"score": 25, "reason": "x"}, "c2": {"score": 20, "reason": "x"}, "c3": {"score": 15, "reason": "x"},
         "c4": {"score": 12, "reason": "x"}, "c5": {"score": 8, "reason": "x"}}',
       'recommend_award', 'solid fix with tests', 'B2') $$,
  'the scorer submits a passing rubric review'
);

select is(
  (select total_score from public.claim_reviews where reviewer_id = '00000000-0000-0000-0000-0000000000c2'),
  80.00::numeric(6, 2),
  'the review total is computed from the criterion scores'
);

-- ---------------------------------------------------------------------------
-- Award issuance
-- ---------------------------------------------------------------------------

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';

select throws_ok(
  $$ select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000001', 'approved',
       'ok', 'Approved', 'req-admin-1', 'B2') $$,
  '42501', null,
  'a platform admin cannot approve awards'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

select throws_like(
  $$ select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000001', 'approved',
       'ok', 'Approved', 'req-b1', 'B1') $$,
  '%D01%',
  'B1 issuance is blocked until decision D01 is resolved'
);

select throws_like(
  $$ select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000001', 'approved',
       'ok', 'Approved', 'req-b3', 'B3') $$,
  '%needs 2 independent%',
  'B3 cannot finalize with a single review'
);

select lives_ok(
  $$ select public.finalize_contribution_claim('32000000-0000-0000-0000-000000000001', 'approved',
       'meets the rubric', 'Approved at B2', 'req-b2-1', 'B2') $$,
  'B2 is approved after all gates pass'
);

select is(
  public.finalize_contribution_claim('32000000-0000-0000-0000-000000000001', 'approved',
    'retry', 'Approved at B2', 'req-b2-2', 'B2'),
  (select id from public.contribution_awards where claim_id = '32000000-0000-0000-0000-000000000001'),
  'a retried approval returns the original award'
);

select is(
  (select count(*) from public.contribution_awards where pull_request_id = '31000000-0000-0000-0000-000000000001'),
  1::bigint,
  'one pull request has exactly one award'
);

reset role;

select is(
  (select sum(amount) from public.xp_transactions x join public.wallets w on w.id = x.wallet_id
   where w.user_id = '00000000-0000-0000-0000-0000000000b1'),
  200::bigint,
  'XP is credited to the XP ledger'
);

select is(
  (select array_agg(kind::text order by kind::text) from public.vc_transactions v join public.wallets w on w.id = v.wallet_id
   where w.user_id = '00000000-0000-0000-0000-0000000000b1'),
  array['contribution_award', 'first_merge_bonus'],
  'VC award and the once-per-member first-merge bonus go to the separate VC ledger'
);

select throws_like(
  $$ update public.vc_transactions set amount = 1 $$,
  '%append-only%',
  'wallet transactions cannot be edited'
);

-- ---------------------------------------------------------------------------
-- Wallet visibility
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select results_eq(
  $$ select xp_total, vc_posted, vc_held, vc_available from public.wallet_balances $$,
  $$ values (200::bigint, 70::bigint, 0::bigint, 70::bigint) $$,
  'a member sees their own separate XP and VC balances'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select is(
  (select count(*) from public.vc_transactions),
  0::bigint,
  'another student cannot see the wallet ledger'
);

-- ---------------------------------------------------------------------------
-- Rewards: terms, stock, reservation and fulfilment
-- ---------------------------------------------------------------------------

reset role;

insert into public.reward_offer_terms (id, version_number, hold_duration, collection_window, cancellation_terms,
                                       exchange_rules, drafted_by) values
  ('40000000-0000-0000-0000-000000000001', 1, interval '7 days', 'fixture window', 'fixture cancellation',
   'fixture exchange', '00000000-0000-0000-0000-0000000000c4');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}';

select lives_ok(
  $$ select public.approve_offer_terms('40000000-0000-0000-0000-000000000001') $$,
  'finance independently approves offer terms'
);

reset role;

insert into public.reward_items (id, name, kind, status, offer_terms_id) values
  ('41000000-0000-0000-0000-000000000001', 'Cohort T-shirt', 'merchandise', 'published',
   '40000000-0000-0000-0000-000000000001');
insert into public.reward_variants (id, item_id, sku, label, vc_price, status) values
  ('42000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-000000000001', 'TSHIRT-M', 'M', 30, 'published');
insert into public.inventory_plans (variant_id, proposed_quantity) values
  ('42000000-0000-0000-0000-000000000001', 100);

select is(
  (select available_qty from public.reward_variants where id = '42000000-0000-0000-0000-000000000001'),
  0,
  'proposed planning quantities add zero available units'
);

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}';

insert into public.inventory_receipts (id, variant_id, quantity_delivered, quantity_accepted, received_by) values
  ('43000000-0000-0000-0000-000000000001', '42000000-0000-0000-0000-000000000001', 1, 1,
   '00000000-0000-0000-0000-0000000000c4');

select throws_ok(
  $$ select public.confirm_inventory_receipt('43000000-0000-0000-0000-000000000001', true) $$,
  '42501', null,
  'the receiver cannot check their own receipt'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c5", "role": "authenticated"}';

select lives_ok(
  $$ select public.confirm_inventory_receipt('43000000-0000-0000-0000-000000000001', true, 'QC passed') $$,
  'an independent custodian confirms the receipt'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ select public.reserve_reward('42000000-0000-0000-0000-000000000001', 'request-0001') $$,
  'a member reserves the last unit'
);

select results_eq(
  $$ select vc_posted, vc_held, vc_available from public.wallet_balances $$,
  $$ values (70::bigint, 30::bigint, 40::bigint) $$,
  'a reservation holds VC without debiting it'
);

select is(
  public.reserve_reward('42000000-0000-0000-0000-000000000001', 'request-0001'),
  (select id from public.reward_reservations where request_id = 'request-0001'),
  'retrying a reservation with the same request id returns the original'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select throws_like(
  $$ select public.reserve_reward('42000000-0000-0000-0000-000000000001', 'request-0002') $$,
  'Sold out',
  'the last unit has one winner'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}';

select lives_ok(
  $$ select public.fulfill_reservation(
       (select id from public.reward_reservations where request_id = 'request-0001'), 'ID checked', true, '42000000-0000-0000-0000-000000000001') $$,
  'a custodian confirms the handover'
);

select is(
  public.fulfill_reservation((select id from public.reward_reservations where request_id = 'request-0001'), 'retry', true, '42000000-0000-0000-0000-000000000001'),
  (select debit_transaction_id from public.vc_holds h
   join public.reward_reservations r on r.id = h.reservation_id where r.request_id = 'request-0001'),
  'retrying fulfilment returns the original debit'
);

reset role;

select is(
  (select count(*) from public.vc_transactions where kind = 'redemption_debit'),
  1::bigint,
  'fulfilment converts the hold into exactly one debit'
);

select results_eq(
  $$ select reserved_qty, fulfilled_qty, available_qty from public.reward_variants
     where id = '42000000-0000-0000-0000-000000000001' $$,
  $$ values (0, 1, 0) $$,
  'stock moves from reserved to fulfilled'
);

insert into public.inventory_receipts (id, variant_id, quantity_delivered, quantity_accepted, received_by) values
  ('43000000-0000-0000-0000-000000000002', '42000000-0000-0000-0000-000000000001', 1, 1,
   '00000000-0000-0000-0000-0000000000c5');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}';
select public.confirm_inventory_receipt('43000000-0000-0000-0000-000000000002', true);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select public.reserve_reward('42000000-0000-0000-0000-000000000001', 'request-0003');

select lives_ok(
  $$ select public.release_reservation(
       (select id from public.reward_reservations where request_id = 'request-0003'), 'cancelled', 'changed my mind') $$,
  'a member cancels their reservation'
);

select results_eq(
  $$ select vc_posted, vc_held, vc_available from public.wallet_balances $$,
  $$ values (40::bigint, 0::bigint, 40::bigint) $$,
  'cancellation releases the VC hold'
);

reset role;

select is(
  (select available_qty from public.reward_variants where id = '42000000-0000-0000-0000-000000000001'),
  1,
  'cancellation releases the reserved unit'
);

-- ---------------------------------------------------------------------------
-- Corrections and appeals
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

select lives_ok(
  $$ select public.correct_contribution_award(
       (select id from public.contribution_awards where claim_id = '32000000-0000-0000-0000-000000000001'),
       'attribution error') $$,
  'an award is corrected with linked reversals'
);

reset role;

select results_eq(
  $$ select count(*) filter (where kind = 'reversal'), sum(amount)
     from public.xp_transactions x join public.wallets w on w.id = x.wallet_id
     where w.user_id = '00000000-0000-0000-0000-0000000000b1' $$,
  $$ values (1::bigint, 0::bigint) $$,
  'the original XP entry is preserved and reversed, never edited'
);

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.appeals (id, claim_id, appellant_id, grounds, status)
     values ('50000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-0000000000b1', 'tier should be higher', 'submitted') $$,
  'the claimant appeals the current decision'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select throws_ok(
  $$ select public.assign_appeal_panelist('50000000-0000-0000-0000-000000000001',
       '00000000-0000-0000-0000-0000000000c2') $$,
  '42501', null,
  'the original scorer cannot sit on the appeal panel'
);

select lives_ok(
  $$ select public.assign_appeal_panelist('50000000-0000-0000-0000-000000000001',
       '00000000-0000-0000-0000-0000000000c7') $$,
  'an independent panelist is assigned'
);

reset role;

select * from finish();
rollback;
