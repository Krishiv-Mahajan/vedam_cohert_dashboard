-- ---------------------------------------------------------------------------
-- Test Suite 12: F37 Activate Future Benefits (R37 / S12 / W09 / W12)
-- ---------------------------------------------------------------------------

begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- ---------------------------------------------------------------------------
-- Fixtures & Setup
-- ---------------------------------------------------------------------------

-- Actors:
-- b1: Active student member 1
-- b2: Active student member 2
-- c4: Rewards custodian (drafts terms, proposes & confirms benefits)
-- c6: Finance lead (approves terms, executes refunds)
-- a1: Governance / approver

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000c4', 'custodian1@test.local'),
  ('00000000-0000-0000-0000-0000000000c6', 'finance@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
select u, r::public.app_role, 'global', false, 'fixture',
       '00000000-0000-0000-0000-0000000000a3', 'active',
       case when u = '00000000-0000-0000-0000-0000000000a1'::uuid
            then '00000000-0000-0000-0000-0000000000a2'::uuid
            else '00000000-0000-0000-0000-0000000000a1'::uuid end,
       now()
from (values
  ('00000000-0000-0000-0000-0000000000a1'::uuid, 'governance'),
  ('00000000-0000-0000-0000-0000000000c4'::uuid, 'rewards_custodian'),
  ('00000000-0000-0000-0000-0000000000c6'::uuid, 'finance_lead')
) g(u, r)
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent')
on conflict (key) do nothing;

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved', '{}', '{}',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now() - interval '1 hour')
on conflict (id) do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[])
on conflict (id) do nothing;

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
                                 consent_given_at, decided_by, decided_at) values
  ('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a1', now()),
  ('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a1', now())
on conflict (id) do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, joined_at, status) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, now() - interval '1 day', 'active'),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 1, now() - interval '1 day', 'active')
on conflict (id) do nothing;

-- Resolve D08 for GitHub account integration fixture
update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-0000-0000-000000000001',
    resolved_by = '00000000-0000-0000-0000-0000000000a1',
    resolved_at = now()
where code = 'D08';

insert into public.github_accounts (user_id, github_user_id, login) values
  ('00000000-0000-0000-0000-0000000000b1', 1001, 'student-one'),
  ('00000000-0000-0000-0000-0000000000b2', 1002, 'student-two')
on conflict do nothing;

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('30000000-0000-0000-0000-000000000001', 5001, 'vedam/example', 'https://github.com/vedam/example')
on conflict do nothing;

insert into public.pull_requests (id, repository_id, github_pr_id, number, title, html_url, author_github_user_id, state, merged_at, closed_at) values
  ('31000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 9001, 1, 'Fix bug 1', 'https://github.com/vedam/example/pull/1', 1001, 'merged', now(), now()),
  ('31000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 9002, 2, 'Fix bug 2', 'https://github.com/vedam/example/pull/2', 1002, 'merged', now(), now())
on conflict do nothing;

insert into public.contribution_claims (id, pull_request_id, claimant_membership_id, cohort_id, status) values
  ('32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'submitted'),
  ('32000000-0000-0000-0000-000000000002', '31000000-0000-0000-0000-000000000002', '23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001', 'submitted')
on conflict do nothing;

insert into public.claim_decisions (id, claim_id, decision, tier, policy_version_id, decided_by, rationale, safe_explanation) values
  ('33000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001', 'approved', 'B2', '11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Approved B2 fixture', 'Approved at B2 fixture'),
  ('33000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000002', 'approved', 'B2', '11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'Approved B2 fixture', 'Approved at B2 fixture')
on conflict do nothing;

insert into public.contribution_awards (id, claim_id, pull_request_id, claim_decision_id, tier, policy_version_id, total_xp, total_vc, issued_by) values
  ('34000000-0000-0000-0000-000000000001', '32000000-0000-0000-0000-000000000001', '31000000-0000-0000-0000-000000000001', '33000000-0000-0000-0000-000000000001', 'B2', '11000000-0000-0000-0000-000000000001', 200, 100, '00000000-0000-0000-0000-0000000000a1'),
  ('34000000-0000-0000-0000-000000000002', '32000000-0000-0000-0000-000000000002', '31000000-0000-0000-0000-000000000002', '33000000-0000-0000-0000-000000000002', 'B2', '11000000-0000-0000-0000-000000000001', 200, 100, '00000000-0000-0000-0000-0000000000a1')
on conflict do nothing;

-- Give b1 and b2 sufficient VC
insert into public.vc_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by) values
  (private.ensure_wallet('00000000-0000-0000-0000-0000000000b1'), 100, 'contribution_award', '34000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1'),
  (private.ensure_wallet('00000000-0000-0000-0000-0000000000b2'), 100, 'contribution_award', '34000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1')
on conflict do nothing;

-- Draft reward offer terms
insert into public.reward_offer_terms (
  id, version_number, hold_duration, collection_window, cancellation_terms, exchange_rules, drafted_by
)
values (
  '40000000-0000-0000-0000-000000000077', 10, interval '7 days', 'Digital transfer within 48h',
  'Full refund on provider cancellation', 'Non-transferable pass', '00000000-0000-0000-0000-0000000000c4'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 1. Authorization: Only rewards_custodian or finance_lead can propose
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_matching(
  $$ select public.propose_future_benefit('Conf Pass', 'Desc', 'SKU-UNAUTH', 'General', 50) $$,
  'Not authorized|permission denied|42501',
  'Test 1: Ordinary student cannot propose a future benefit'
);

-- ---------------------------------------------------------------------------
-- 2. Propose a Future Benefit (Custodian)
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}';

select lives_ok(
  $$ select public.propose_future_benefit(
       'TechConf 2027 Full Pass',
       'Sponsored 3-day full conference pass with workshop access',
       'BEN-TECHCONF-2027',
       'Full Access Pass',
       50,
       'Proposed through sponsor partnership lead'
     ) $$,
  'Test 2: Rewards custodian successfully proposes a future benefit'
);

-- Extract proposed item and variant IDs
select is(
  (select count(*) from public.reward_items where name = 'TechConf 2027 Full Pass' and status = 'proposed'),
  1::bigint,
  'Test 3: Future benefit starts disabled in proposed status'
);

select is(
  (select status from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
  'draft'::public.reward_variant_status,
  'Test 4: Child variant starts in draft status'
);

select is(
  (select received_qty from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
  0,
  'Test 5: Proposed benefit starts with 0 received stock'
);

-- ---------------------------------------------------------------------------
-- 3. Acceptance Check 1: An unconfirmed conference pass cannot be reserved
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_matching(
  $$ select public.reserve_reward(
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       'req-unconfirmed-001'
     ) $$,
  'not available for reservation',
  'Test 6: An unconfirmed conference pass cannot be reserved'
);

-- ---------------------------------------------------------------------------
-- 4. Invariant: Unconfirmed benefit cannot be published directly
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}';

select throws_matching(
  $$ update public.reward_items
     set status = 'published'
     where name = 'TechConf 2027 Full Pass' $$,
  'Blocked: policy decision D05|Benefits need confirmed provider rights|violates check constraint',
  'Test 7: Direct publication of unconfirmed benefit is blocked by database constraints/triggers'
);

-- ---------------------------------------------------------------------------
-- 5. Confirm Provider Rights and Capacity Allotment (Custodian)
-- ---------------------------------------------------------------------------

select lives_ok(
  $$ select public.confirm_future_benefit(
       (select id from public.reward_items where name = 'TechConf 2027 Full Pass'),
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       2, -- Confirmed allotment of exactly 2 passes
       'Organizer partnership agreement verified and 2 attendee codes allocated'
     ) $$,
  'Test 8: Custodian confirms provider rights and confirmed allotment of 2 passes'
);

select is(
  (select status from public.reward_items where name = 'TechConf 2027 Full Pass'),
  'confirmed'::public.reward_item_status,
  'Test 9: Item status transitioned to confirmed'
);

select is(
  (select provider_confirmed_by from public.reward_items where name = 'TechConf 2027 Full Pass'),
  '00000000-0000-0000-0000-0000000000c4'::uuid,
  'Test 10: Provider confirmed by actor is accurately recorded'
);

select is(
  (select received_qty from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
  2,
  'Test 11: Variant received stock credited with exactly the confirmed allotment (2)'
);

select is(
  (select count(*) from public.stock_movements
   where variant_id = (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027')
     and movement = 'receipt'),
  1::bigint,
  'Test 12: Stock movement record created for the capacity receipt'
);

-- ---------------------------------------------------------------------------
-- 6. Publication Gate: Decision D05 Assertion & Approved Terms Requirement
-- ---------------------------------------------------------------------------

-- Attempt to publish while terms are still draft
select throws_matching(
  $$ select public.publish_future_benefit(
       (select id from public.reward_items where name = 'TechConf 2027 Full Pass'),
       '40000000-0000-0000-0000-000000000077'
     ) $$,
  'Blocked: policy decision D05|without approved offer terms',
  'Test 13: Publication blocked when D05 is unresolved or terms are not approved'
);

-- Independently approve the terms (Finance lead c6 approves terms drafted by c4)
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}';

select lives_ok(
  $$ select public.approve_offer_terms('40000000-0000-0000-0000-000000000077') $$,
  'Test 14: Finance lead independently approves offer terms'
);

-- Now resolve D05 in fixture
reset role;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-0000-0000-000000000001',
    resolved_by = '00000000-0000-0000-0000-0000000000a1',
    resolved_at = now()
where code = 'D05';

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}';

-- Publish the confirmed future benefit
select lives_ok(
  $$ select public.publish_future_benefit(
       (select id from public.reward_items where name = 'TechConf 2027 Full Pass'),
       '40000000-0000-0000-0000-000000000077'
     ) $$,
  'Test 15: Confirmed benefit publishes successfully with approved terms and resolved D05'
);

select is(
  (select status from public.reward_items where name = 'TechConf 2027 Full Pass'),
  'published'::public.reward_item_status,
  'Test 16: Item status is published'
);

select is(
  (select status from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
  'published'::public.reward_variant_status,
  'Test 17: Variant status is published'
);

-- ---------------------------------------------------------------------------
-- 7. Reservation & Allotment Invariant (Published count cannot exceed allotment)
-- ---------------------------------------------------------------------------

-- Student b1 reserves pass 1
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ select public.reserve_reward(
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       'req-pass-001'
     ) $$,
  'Test 18: Student b1 reserves the 1st confirmed pass'
);

-- Idempotency check: duplicate reservation with same request_id returns original
select is(
  public.reserve_reward(
    (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
    'req-pass-001'
  ),
  (select id from public.reward_reservations where request_id = 'req-pass-001'),
  'Test 19: Retrying reservation with same request_id returns existing reservation'
);

-- Student b2 reserves pass 2
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select lives_ok(
  $$ select public.reserve_reward(
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       'req-pass-002'
     ) $$,
  'Test 20: Student b2 reserves the 2nd confirmed pass'
);

-- Acceptance check 2: Published seat count cannot exceed confirmed allotment (2)
-- Attempting to reserve a 3rd pass must fail with Sold out
select throws_matching(
  $$ select public.reserve_reward(
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       'req-pass-003'
     ) $$,
  'Sold out',
  'Test 21: Published seat count cannot exceed confirmed allotment (attempting 3rd throws Sold out)'
);

-- ---------------------------------------------------------------------------
-- 8. Traceable Refund on Provider Failure (Unfulfilled Reservation)
-- ---------------------------------------------------------------------------

-- Custodian processes provider failure for reservation 2 (unfulfilled)
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c4", "role": "authenticated"}';

select lives_ok(
  $$ select public.process_benefit_provider_failure(
       (select id from public.reward_reservations where request_id = 'req-pass-002'),
       'Conference organizers announced event cancellation due to venue issue'
     ) $$,
  'Test 22: Provider failure releases unfulfilled reservation and VC hold'
);

select is(
  (select status from public.reward_reservations where request_id = 'req-pass-002'),
  'failed'::public.reservation_status,
  'Test 23: Reservation status set to failed'
);

select is(
  (select status from public.vc_holds where reservation_id = (select id from public.reward_reservations where request_id = 'req-pass-002')),
  'released'::public.hold_status,
  'Test 24: VC hold is cleanly released back to student b2'
);

-- ---------------------------------------------------------------------------
-- 9. Traceable Refund on Provider Failure (Fulfilled Redemption)
-- ---------------------------------------------------------------------------

-- Custodian c4 marks ready and fulfills reservation 1
select public.mark_reservation_ready((select id from public.reward_reservations where request_id = 'req-pass-001'));
select public.fulfill_reservation(
  (select id from public.reward_reservations where request_id = 'req-pass-001'),
  'Code verified and digital pass issued',
  true,
  (select id from public.reward_variants where sku='BEN-TECHCONF-2027')
);

select is(
  (select status from public.reward_reservations where request_id = 'req-pass-001'),
  'fulfilled'::public.reservation_status,
  'Test 25: Reservation 1 is marked fulfilled'
);

-- Provider failure occurs post-fulfillment (e.g. ticket invalid at venue door)
-- Finance lead c6 processes traceable refund (Separation of duties: c6 is not recipient b1 and not fulfiller c4)
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}';

select lives_ok(
  $$ select public.process_benefit_provider_failure(
       (select id from public.reward_reservations where request_id = 'req-pass-001'),
       'Provider revoked ticket registration key; full VC refund authorized'
     ) $$,
  'Test 26: Finance lead executes traceable refund for fulfilled benefit provider failure'
);

select is(
  (select status from public.reward_reservations where request_id = 'req-pass-001'),
  'refunded'::public.reservation_status,
  'Test 27: Reservation 1 status set to refunded'
);

select is(
  (select count(*) from public.vc_transactions
   where kind = 'reversal'
     and reverses_transaction_id = (
       select id from public.vc_transactions
       where reservation_id = (select id from public.reward_reservations where request_id = 'req-pass-001')
         and kind = 'redemption_debit'
     )),
  1::bigint,
  'Test 28: Append-only VC reversal transaction created restoring original VC to student b1'
);

select * from finish();
rollback;
