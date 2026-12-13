-- ---------------------------------------------------------------------------
-- Test Suite 12: F37 Activate Future Benefits (R37 / S12 / W09 / W12)
-- ---------------------------------------------------------------------------

begin;
create extension if not exists pgtap with schema extensions;
select plan(96);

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
  'Use the benefit commands',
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
       '40000000-0000-0000-0000-000000000077',
       (select jsonb_object_agg(id,jsonb_build_object('sku',sku,'label',label,'vc_price',50,'available_qty',2))
        from public.reward_variants where sku = 'BEN-TECHCONF-2027')
     ) $$,
  'Blocked: policy decision D05|without approved offer terms',
  'Test 13: Publication blocked when D05 is unresolved or terms are not approved'
);

-- Draft benefit-scoped terms without superseding unrelated merchandise terms.
select is(public.draft_benefit_offer_terms(
  '40000000-0000-4000-8000-000000000091',
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  24,'Collection desk','Before issue','Explicit member consent'),
  '40000000-0000-4000-8000-000000000091'::uuid,'Create benefit terms draft');
select is(public.draft_benefit_offer_terms(
  '40000000-0000-4000-8000-000000000091',
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  24,'Collection desk','Before issue','Explicit member consent'),
  '40000000-0000-4000-8000-000000000091'::uuid,'Exact draft retry reuses the original version');
select throws_ok($$ select public.draft_benefit_offer_terms(
  '40000000-0000-4000-8000-000000000091',
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  48,'Collection desk','Before issue','Explicit member consent') $$,
  'P3701',null,'A changed terms retry cannot overwrite the reviewed draft');

create function pg_temp.reviewed_benefit_terms(p_id uuid) returns jsonb language sql stable as $$
  select jsonb_build_object('item_id',benefit_item_id,'version',version_number,'hold',hold_duration::text,
    'collection',collection_window,'cancellation',cancellation_terms,'exchange',exchange_rules)
  from public.reward_offer_terms where id=p_id
$$;

select is(public.confirm_additional_benefit_option(
  '42000000-0000-4000-8000-000000000091',
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  'BEN-TECHCONF-REPLACEMENT','Alternate pass',75,1,'Provider confirmed a separate replacement option'),
  '42000000-0000-4000-8000-000000000091'::uuid,'Record confirmed alternate capacity');
select is(public.confirm_additional_benefit_option(
  '42000000-0000-4000-8000-000000000091',
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  'BEN-TECHCONF-REPLACEMENT','Alternate pass',75,1,'Provider confirmed a separate replacement option'),
  '42000000-0000-4000-8000-000000000091'::uuid,'Alternate confirmation retry is idempotent');
select is((select count(*) from public.stock_movements
  where variant_id='42000000-0000-4000-8000-000000000091' and movement='receipt'),
  1::bigint,'Retry cannot duplicate alternate capacity receipt');

-- Independently approve the terms (Finance lead c6 approves terms drafted by c4)
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}';

select lives_ok(
  $$ select public.approve_offer_terms('40000000-0000-0000-0000-000000000077') $$,
  'Test 14: Finance lead independently approves offer terms'
);

select throws_ok($$ select public.approve_benefit_offer_terms(
  '40000000-0000-4000-8000-000000000091', '{}'::jsonb) $$,
  'P3701',null,'Approval needs the exact terms shown to the reviewer');
select lives_ok($$ select public.approve_benefit_offer_terms(
  '40000000-0000-4000-8000-000000000091', pg_temp.reviewed_benefit_terms('40000000-0000-4000-8000-000000000091')) $$,
  'Finance independently approves the reviewed terms');
select is((select status::text from public.reward_offer_terms where id='40000000-0000-0000-0000-000000000077'),
  'approved','Approving benefit-specific terms leaves programme-wide terms approved');
select public.draft_benefit_offer_terms('40000000-0000-4000-8000-000000000092',
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  24,'Collection desk','Before issue','Explicit member consent');
select throws_ok($$ select public.approve_benefit_offer_terms(
  '40000000-0000-4000-8000-000000000092', pg_temp.reviewed_benefit_terms('40000000-0000-4000-8000-000000000092')) $$,
  '42501',null,'Finance drafter cannot approve their own benefit terms');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*) from public.reward_offer_terms where id='40000000-0000-4000-8000-000000000091'),
  0::bigint,'Member cannot read approved terms for an unpublished benefit');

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

select ok(not has_function_privilege('authenticated','private.publish_future_benefit(uuid,uuid)','execute'),
  'Staff cannot bypass the publication review command');
select throws_ok($$ select public.publish_future_benefit(
  (select id from public.reward_items where name = 'TechConf 2027 Full Pass'),
  '40000000-0000-4000-8000-000000000091', '{}'::jsonb) $$,
  'P3701', null, 'Missing reviewed options cannot publish');
select throws_ok($$ select public.publish_future_benefit(
  (select id from public.reward_items where name = 'TechConf 2027 Full Pass'),
  '40000000-0000-4000-8000-000000000091',
  (select jsonb_object_agg(id,jsonb_build_object('sku',sku,'label',label,'vc_price',case when sku='BEN-TECHCONF-2027' then 49 else 75 end,'available_qty',case when sku='BEN-TECHCONF-2027' then 2 else 1 end))
   from public.reward_variants where sku in ('BEN-TECHCONF-2027','BEN-TECHCONF-REPLACEMENT'))) $$,
  'P3701', null, 'Stale reviewed price cannot publish');
select throws_ok($$ select public.publish_future_benefit(
  (select id from public.reward_items where name = 'TechConf 2027 Full Pass'),
  '40000000-0000-4000-8000-000000000091',
  (select jsonb_object_agg(id,jsonb_build_object('sku',sku,'label',label,'vc_price',case when sku='BEN-TECHCONF-2027' then 50 else 75 end,'available_qty',case when sku='BEN-TECHCONF-2027' then 3 else 1 end))
   from public.reward_variants where sku in ('BEN-TECHCONF-2027','BEN-TECHCONF-REPLACEMENT'))) $$,
  'P3701', null, 'Stale reviewed capacity cannot publish');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select public.propose_future_benefit('Separate provider offer',null,'BEN-OTHER','Other pass',25,'Fixture offer');
select public.draft_benefit_offer_terms('40000000-0000-4000-8000-000000000093',
  (select id from public.reward_items where name='Separate provider offer'),
  24,'Collection desk','Before issue','Explicit member consent');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select public.approve_benefit_offer_terms(
  '40000000-0000-4000-8000-000000000093', pg_temp.reviewed_benefit_terms('40000000-0000-4000-8000-000000000093'));
select throws_ok($$ select public.publish_future_benefit(
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  '40000000-0000-4000-8000-000000000093', '{}'::jsonb) $$,
  '22023','Terms belong to another benefit','Approved terms cannot be reused on an unrelated offer');

-- Publish the confirmed future benefit
select lives_ok(
  $$ select public.publish_future_benefit(
       (select id from public.reward_items where name = 'TechConf 2027 Full Pass'),
       '40000000-0000-0000-0000-000000000077',
       (select jsonb_object_agg(id,jsonb_build_object('sku',sku,'label',label,'vc_price',case when sku='BEN-TECHCONF-2027' then 50 else 75 end,'available_qty',case when sku='BEN-TECHCONF-2027' then 2 else 1 end))
        from public.reward_variants where sku in ('BEN-TECHCONF-2027','BEN-TECHCONF-REPLACEMENT'))
     ) $$,
  'Test 15: Confirmed benefit publishes successfully with approved terms and resolved D05'
);

select is(
  (select status from public.reward_items where name = 'TechConf 2027 Full Pass'),
  'published'::public.reward_item_status,
  'Test 16: Item status is published'
);

select is(
  (select status from public.reward_variants where sku='BEN-TECHCONF-2027'),
  'published'::public.reward_variant_status,
  'Test 17: Variant status is published'
);

-- ---------------------------------------------------------------------------
-- 7. Reservation & Allotment Invariant (Published count cannot exceed allotment)
-- ---------------------------------------------------------------------------

create function pg_temp.reviewed_main_pass() returns jsonb language sql stable as $$
  select jsonb_build_object('item',i.name,'variant',v.label,'vc_price',v.vc_price,'terms_version',t.version_number,
    'hold_duration',t.hold_duration::text,'collection_window',t.collection_window,
    'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules)
  from public.reward_variants v join public.reward_items i on i.id=v.item_id
    join public.reward_offer_terms t on t.id=i.offer_terms_id where v.sku='BEN-TECHCONF-2027'
$$;

-- Student b1 reserves pass 1
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$ select public.reserve_reward(
  (select id from public.reward_variants where sku='BEN-TECHCONF-2027'),'benefit-without-review') $$,
  'P1901',null,'Legacy reservation command cannot skip reviewed benefit terms');
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ select public.reserve_reward_confirmed(
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       'req-pass-001', pg_temp.reviewed_main_pass()
     ) $$,
  'Test 18: Student b1 reserves the 1st confirmed pass'
);

-- Idempotency check: duplicate reservation with same request_id returns original
select is(
  public.reserve_reward_confirmed(
    (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
    'req-pass-001', pg_temp.reviewed_main_pass()
  ),
  (select id from public.reward_reservations where request_id = 'req-pass-001'),
  'Test 19: Retrying reservation with same request_id returns existing reservation'
);

-- Approve a new programme-wide version so the published item's old terms
-- become superseded, then attach its independently reviewed benefit terms.
reset role;
insert into public.reward_offer_terms(id,version_number,hold_duration,collection_window,cancellation_terms,exchange_rules,drafted_by)
values('40000000-0000-4000-8000-000000000094',90,interval '1 day','New standard collection','New standard cancellation','Member consent','00000000-0000-0000-0000-0000000000c4');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select public.approve_offer_terms('40000000-0000-4000-8000-000000000094');
select is((select status::text from public.reward_offer_terms where id='40000000-0000-0000-0000-000000000077'),
  'superseded','Programme-wide approval supersedes the original template');
select throws_ok($$select public.rollover_future_benefit_terms(
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  '40000000-0000-0000-0000-000000000077','40000000-0000-4000-8000-000000000093')$$,
  '22023',null,'Rollover rejects another benefit’s terms');
select lives_ok($$select public.rollover_future_benefit_terms(
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  '40000000-0000-0000-0000-000000000077','40000000-0000-4000-8000-000000000091')$$,
  'Apply reviewed terms to the published benefit');
select lives_ok($$select public.rollover_future_benefit_terms(
  (select id from public.reward_items where name='TechConf 2027 Full Pass'),
  '40000000-0000-0000-0000-000000000077','40000000-0000-4000-8000-000000000091')$$,
  'Exact rollover retry succeeds without changing stock');
select results_eq(
  $$select offer_terms_id, terms_snapshot->>'terms_version' from public.reward_reservations where request_id='req-pass-001'$$,
  $$values ('40000000-0000-0000-0000-000000000077'::uuid,'10'::text)$$,
  'Existing hold preserves the original terms and snapshot');

-- Student b2 reserves pass 2
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select lives_ok(
  $$ select public.reserve_reward_confirmed(
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       'req-pass-002', pg_temp.reviewed_main_pass()
     ) $$,
  'Test 20: Student b2 reserves the 2nd confirmed pass'
);

select is((select offer_terms_id from public.reward_reservations where request_id='req-pass-002'),
  '40000000-0000-4000-8000-000000000091'::uuid,'A new reservation uses the rolled-over terms');

-- Acceptance check 2: Published seat count cannot exceed confirmed allotment (2)
-- Attempting to reserve a 3rd pass must fail with Sold out
select throws_matching(
  $$ select public.reserve_reward_confirmed(
       (select id from public.reward_variants where sku = 'BEN-TECHCONF-2027'),
       'req-pass-003', pg_temp.reviewed_main_pass()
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
       'Conference organizers announced event cancellation due to venue issue','reserved'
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

select lives_ok($$select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-pass-002'),
  'Conference organizers announced event cancellation due to venue issue','reserved')$$,
  'Exact provider failure retry does not quarantine capacity twice');
select results_eq(
  $$select available_qty,quarantined_qty from public.reward_variants where sku='BEN-TECHCONF-2027'$$,
  $$values (0,1)$$,'Lost capacity remains unavailable after the hold is released');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_matching($$select public.reserve_reward_confirmed(
  (select id from public.reward_variants where sku='BEN-TECHCONF-2027'),
  'req-provider-lost-capacity',pg_temp.reviewed_main_pass())$$,'Sold out',
  'The member cannot re-reserve the cancelled seat');
select public.reserve_reward_confirmed(
  '42000000-0000-4000-8000-000000000091','req-ordinary-cancel',
  jsonb_build_object('item','TechConf 2027 Full Pass','variant','Alternate pass','vc_price',75,
    'terms_version',(select version_number from public.reward_offer_terms where id='40000000-0000-4000-8000-000000000091'),
    'hold_duration',(select hold_duration::text from public.reward_offer_terms where id='40000000-0000-4000-8000-000000000091'),
    'collection_window','Collection desk','cancellation_terms','Before issue','exchange_rules','Explicit member consent'));
select public.release_reservation((select id from public.reward_reservations where request_id='req-ordinary-cancel'),
  'cancelled','Member cancelled an otherwise usable seat');
select is((select available_qty from public.reward_variants where sku='BEN-TECHCONF-REPLACEMENT'),1,
  'Ordinary member cancellation returns a usable seat to availability');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- 9. Traceable Refund on Provider Failure (Fulfilled Redemption)
-- ---------------------------------------------------------------------------

-- Custodian c4 marks ready and fulfills reservation 1
select public.mark_reservation_ready((select id from public.reward_reservations where request_id = 'req-pass-001'));
select throws_ok($$ select public.fulfill_reservation(
  (select id from public.reward_reservations where request_id='req-pass-001'),
  'Attempt to issue alternate without member consent',true,'42000000-0000-4000-8000-000000000091') $$,
  'P4005',null,'Alternate handover requires an exact member agreement');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok($$ select public.agree_to_substitute(
  (select id from public.reward_reservations where request_id='req-pass-001'),
  '42000000-0000-4000-8000-000000000091',0) $$,'Member explicitly agrees to confirmed replacement option');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';

select public.fulfill_reservation(
  (select id from public.reward_reservations where request_id = 'req-pass-001'),
  'Code verified and digital pass issued',
  true,
  '42000000-0000-4000-8000-000000000091'
);

select is(
  (select status from public.reward_reservations where request_id = 'req-pass-001'),
  'fulfilled'::public.reservation_status,
  'Test 25: Reservation 1 is marked fulfilled'
);

select throws_ok($$ select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-pass-001'),
  'Provider revoked ticket after issue','fulfilled') $$,'42501',null,'Custodian cannot refund their own handover');

-- Agreement keeps the original held until issuance. A provider failure should
-- release the original and remove capacity only from the affected option.
select public.propose_future_benefit('Substitute failure event',null,'BEN-FAIL-ORIG','Original',10,'Fixture offer');
select public.confirm_future_benefit(
  (select id from public.reward_items where name='Substitute failure event'),
  (select id from public.reward_variants where sku='BEN-FAIL-ORIG'),2,'Confirmed original allocation');
select public.confirm_additional_benefit_option('42000000-0000-4000-8000-000000000095',
  (select id from public.reward_items where name='Substitute failure event'),
  'BEN-FAIL-ALT','Alternative with stock',10,1,'Confirmed alternate allocation');
select public.confirm_additional_benefit_option('42000000-0000-4000-8000-000000000096',
  (select id from public.reward_items where name='Substitute failure event'),
  'BEN-FAIL-FULL','Later fully booked alternate',10,1,'Confirmed alternate allocation');
select public.publish_future_benefit((select id from public.reward_items where name='Substitute failure event'),
  '40000000-0000-4000-8000-000000000094',
  (select jsonb_object_agg(id,jsonb_build_object('sku',sku,'label',label,'vc_price',vc_price,'available_qty',available_qty))
   from public.reward_variants where sku in ('BEN-FAIL-ORIG','BEN-FAIL-ALT','BEN-FAIL-FULL')));

create function pg_temp.provider_failure_snapshot(p_sku text) returns jsonb language sql stable as $$
  select jsonb_build_object('item',i.name,'variant',v.label,'vc_price',v.vc_price,'terms_version',t.version_number,
    'hold_duration',t.hold_duration::text,'collection_window',t.collection_window,
    'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules)
  from public.reward_variants v join public.reward_items i on i.id=v.item_id
    join public.reward_offer_terms t on t.id=i.offer_terms_id where v.sku=p_sku
$$;

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select public.reserve_reward_confirmed((select id from public.reward_variants where sku='BEN-FAIL-ORIG'),
  'req-substitute-fails',pg_temp.provider_failure_snapshot('BEN-FAIL-ORIG'));
select public.agree_to_substitute((select id from public.reward_reservations where request_id='req-substitute-fails'),
  '42000000-0000-4000-8000-000000000095',0);

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-substitute-fails'),
  'Agreed substitute withdrawn before collection','reserved')$$,'Record pre-issue failure of the agreed option');
select results_eq($$select available_qty,reserved_qty,quarantined_qty from public.reward_variants where sku='BEN-FAIL-ORIG'$$,
  $$values (2,0,0)$$,'Release restores the original unit to availability');
select results_eq($$select available_qty,reserved_qty,quarantined_qty from public.reward_variants where sku='BEN-FAIL-ALT'$$,
  $$values (0,0,1)$$,'The failed substitute loses one unit of available stock');
select is((select count(*) from public.stock_movements
  where reservation_id=(select id from public.reward_reservations where request_id='req-substitute-fails')
    and movement='quarantine' and variant_id='42000000-0000-4000-8000-000000000095'),1::bigint,
  'The stock movement identifies the failed option');
select lives_ok($$select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-substitute-fails'),
  'Agreed substitute withdrawn before collection','reserved')$$,'The exact release retry succeeds');
select is((select quarantined_qty from public.reward_variants where sku='BEN-FAIL-ALT'),1,
  'A retry does not consume more stock');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is((select h.status::text from public.vc_holds h join public.reward_reservations r on r.id=h.reservation_id
  where r.request_id='req-substitute-fails'),'released','The member hold is released');
select public.reserve_reward_confirmed((select id from public.reward_variants where sku='BEN-FAIL-ORIG'),
  'req-later-full-substitute',pg_temp.provider_failure_snapshot('BEN-FAIL-ORIG'));
select public.agree_to_substitute((select id from public.reward_reservations where request_id='req-later-full-substitute'),
  '42000000-0000-4000-8000-000000000096',0);

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select public.reserve_reward_confirmed('42000000-0000-4000-8000-000000000096',
  'req-last-direct-alternate',pg_temp.provider_failure_snapshot('BEN-FAIL-FULL'));

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.mark_reservation_ready(
  (select id from public.reward_reservations where request_id='req-later-full-substitute'))$$,'A member can reach ready status before a provider failure');
select lives_ok($$select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-later-full-substitute'),
  'Agreed substitute withdrawn after other bookings','ready_for_collection')$$,
  'Release succeeds even when another member holds the final substitute unit');
select results_eq(
  $$select available_qty,reserved_qty,quarantined_qty,reconciliation_blocked from public.reward_variants where sku='BEN-FAIL-FULL'$$,
  $$values (0,1,0,true)$$,'Fully booked failed option is suspended without stealing a held unit or making stock negative');
select is((select available_qty from public.reward_variants where sku='BEN-FAIL-ORIG'),2,
  'The second failed substitute leaves original capacity available too');
select throws_ok($$select public.mark_reservation_ready(
  (select id from public.reward_reservations where request_id='req-last-direct-alternate'))$$,
  'P6006',null,'Handover is blocked for the suspended option');
reset role;
select is((select count(*) from public.audit_events
  where entity_id='42000000-0000-4000-8000-000000000096' and action='rewards.benefit.capacity.reconciliation_required'),
  1::bigint,'Suspension records an auditable reconciliation requirement');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select h.status::text from public.vc_holds h join public.reward_reservations r on r.id=h.reservation_id
  where r.request_id='req-last-direct-alternate'),'active','Other members retain their active holds');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';

-- Offer-level cancellation works before the first booking.
select public.propose_future_benefit('Unbooked event',null,'BEN-UNBOOKED','Unbooked pass',25,'Fixture offer');
select throws_ok($$select public.cancel_benefit_offer(
  (select id from public.reward_items where name='Unbooked event'),'Organizer cancelled this event')$$,
  'P3701',null,'A proposal is not a published offer');
select public.confirm_future_benefit(
  (select id from public.reward_items where name='Unbooked event'),
  (select id from public.reward_variants where sku='BEN-UNBOOKED'),3,'Confirmed allocation');
select public.publish_future_benefit((select id from public.reward_items where name='Unbooked event'),
  '40000000-0000-4000-8000-000000000094',
  (select jsonb_object_agg(id,jsonb_build_object('sku',sku,'label',label,'vc_price',vc_price,'available_qty',available_qty))
   from public.reward_variants where sku='BEN-UNBOOKED'));
select set_config('test.unbooked_item',(select id::text from public.reward_items where name='Unbooked event'),true);
select set_config('test.unbooked_variant',(select id::text from public.reward_variants where sku='BEN-UNBOOKED'),true);
select is((select count(*) from public.reward_reservations where variant_id=current_setting('test.unbooked_variant')::uuid),
  0::bigint,'The published event has no bookings');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok($$select public.cancel_benefit_offer(current_setting('test.unbooked_item')::uuid,'Member cannot cancel the event')$$,
  '42501',null,'Members cannot cancel offers');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.cancel_benefit_offer(current_setting('test.unbooked_item')::uuid,E'    \n   ')$$,
  '22023',null,'A whitespace-only cancellation reason is rejected');
select is(public.cancel_benefit_offer(current_setting('test.unbooked_item')::uuid,'Provider cancelled before bookings'),
  current_setting('test.unbooked_item')::uuid,'An offer can be cancelled without a reservation');
select is(public.cancel_benefit_offer(current_setting('test.unbooked_item')::uuid,'Provider cancelled before bookings'),
  current_setting('test.unbooked_item')::uuid,'Cancellation retries succeed without duplicating the decision');
select ok((select reconciliation_blocked from public.reward_variants where sku='BEN-UNBOOKED'),
  'The offer option is suspended from fulfillment');
select is((select status::text from public.reward_items where name='Unbooked event'),'retired',
  'The unbooked offer is retired');

reset role;
select is((select count(*) from public.audit_events where entity_id=current_setting('test.unbooked_item')::uuid
  and action='rewards.benefit.provider_cancelled' and reason='Provider cancelled before bookings'
  and actor_id='00000000-0000-0000-0000-0000000000c4'),1::bigint,'Exactly one cancellation decision records the actor and reason');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is((select count(*) from public.reward_items where name='Unbooked event'),0::bigint,
  'The unbooked cancelled event is absent from the catalogue');
select throws_ok($$select public.reserve_reward_confirmed(current_setting('test.unbooked_variant')::uuid,
  'req-after-event-cancellation','{}'::jsonb)$$,'P1901',null,'A stale catalogue page cannot book the cancelled offer');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';

-- Cancel a separate event with more than one existing reservation.
select public.confirm_future_benefit(
  (select id from public.reward_items where name='Separate provider offer'),
  (select id from public.reward_variants where sku='BEN-OTHER'),
  3,'Verified event allocation');
select public.publish_future_benefit((select id from public.reward_items where name='Separate provider offer'),
  '40000000-0000-4000-8000-000000000093',
  (select jsonb_object_agg(id,jsonb_build_object('sku',sku,'label',label,'vc_price',vc_price,'available_qty',available_qty))
    from public.reward_variants where sku='BEN-OTHER'));
create function pg_temp.reviewed_event_pass() returns jsonb language sql stable as $$
  select jsonb_build_object('item',i.name,'variant',v.label,'vc_price',v.vc_price,'terms_version',t.version_number,
    'hold_duration',t.hold_duration::text,'collection_window',t.collection_window,
    'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules)
  from public.reward_variants v join public.reward_items i on i.id=v.item_id
    join public.reward_offer_terms t on t.id=i.offer_terms_id where v.sku='BEN-OTHER'
$$;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select public.reserve_reward_confirmed((select id from public.reward_variants where sku='BEN-OTHER'),
  'req-event-first',pg_temp.reviewed_event_pass());
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select public.reserve_reward_confirmed((select id from public.reward_variants where sku='BEN-OTHER'),
  'req-event-second',pg_temp.reviewed_event_pass());
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-event-first'),
  'This reservation failed individually','reserved')$$,'Reconcile just one reservation first');
select lives_ok($$select public.cancel_benefit_offer(
  (select id from public.reward_items where name='Separate provider offer'),
  'The provider later cancelled the entire event')$$,'Offer cancellation does not depend on a reconcilable reservation');
select is((select status::text from public.reward_items where name='Separate provider offer'),'retired',
  'The event-wide cancellation takes the offer off sale');
select throws_ok($$select public.mark_reservation_ready(
  (select id from public.reward_reservations where request_id='req-event-second'))$$,
  'P6006',null,'Event-wide cancellation blocks preparation of remaining reservations');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is((select status::text from public.vc_holds where reservation_id=
  (select id from public.reward_reservations where request_id='req-event-second')),'active',
  'Other holds remain active until individually reconciled');
select is((select count(*) from public.reward_items where name='Separate provider offer'),0::bigint,
  'Cancelled event is hidden from members');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';

-- The independent finance reviewer can still refund after the issuer leaves Rewards.
reset role;
update public.role_grants set status='revoked',revoked_at=now(),
  revoked_by='00000000-0000-0000-0000-0000000000a1',revoke_reason='Benefit handoff fixture'
where user_id='00000000-0000-0000-0000-0000000000c4' and role='rewards_custodian';
set local role authenticated;

-- Provider failure occurs post-fulfillment (e.g. ticket invalid at venue door)
-- Finance lead c6 processes traceable refund (Separation of duties: c6 is not recipient b1 and not fulfiller c4)
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c6", "role": "authenticated"}';
select is((select amount from public.vc_transactions where kind='redemption_debit'
  and reservation_id=(select id from public.reward_reservations where request_id='req-pass-001')),
  -50,'Replacement issuance charges the original held price');


select throws_ok($$ select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-pass-001'),
  'Old release confirmation cannot authorize a refund','reserved') $$,
  'P3701',null,'Provider failure cannot switch from hold release to refund after review');

select lives_ok(
  $$ select public.process_benefit_provider_failure(
       (select id from public.reward_reservations where request_id = 'req-pass-001'),
       'Provider revoked ticket registration key; full VC refund authorized','fulfilled'
     ) $$,
  'Test 26: Finance lead executes traceable refund for fulfilled benefit provider failure'
);

select is(
  (select status from public.reward_reservations where request_id = 'req-pass-001'),
  'refunded'::public.reservation_status,
  'Test 27: Reservation 1 status set to refunded'
);

select results_eq(
  $$ select fulfilled_by,refunded_by from public.reward_reservations where request_id='req-pass-001' $$,
  $$ values ('00000000-0000-0000-0000-0000000000c4'::uuid,'00000000-0000-0000-0000-0000000000c6'::uuid) $$,
  'The revoked issuer and independent recorder remain separate in the refund history'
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

select lives_ok($$ select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-pass-001'),
  'Provider revoked ticket registration key; full VC refund authorized','fulfilled') $$,
  'Exact provider failure retry returns the existing refund');
select throws_ok($$ select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='req-pass-001'),
  'A different reason must not rewrite the recorded refund','fulfilled') $$,
  'P3701',null,'Changed retry cannot rewrite a provider failure');
reset role;
insert into public.reward_items(id,name,kind,status,offer_terms_id)
values('41000000-0000-4000-8000-000000000099','Merchandise scope fixture','merchandise','published',
  '40000000-0000-4000-8000-000000000094');
insert into public.reward_variants(id,item_id,sku,label,vc_price,status,received_qty)
values('42000000-0000-4000-8000-000000000099','41000000-0000-4000-8000-000000000099',
  'F37-MERCH-SCOPE','Shirt',5,'published',1);
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select public.reserve_reward('42000000-0000-4000-8000-000000000099','pr9-merchandise-scope');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select throws_ok($$ select public.process_benefit_provider_failure(
  (select id from public.reward_reservations where request_id='pr9-merchandise-scope'),
  'Benefit command cannot release merchandise','reserved') $$,
  'P0002','Benefit reservation unavailable','Provider-failure endpoint cannot close merchandise');
select is((select status::text from public.reward_reservations where request_id='pr9-merchandise-scope'),
  'reserved','Denied provider failure leaves the merchandise hold in place');
select * from finish();
rollback;
