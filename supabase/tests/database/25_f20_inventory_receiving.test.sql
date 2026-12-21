begin;
create extension if not exists pgtap with schema extensions;
select plan(98);
-- BEGIN F20 FIXTURES

-- F19 TEST FIXTURE ONLY. Caller wraps this in a rollback transaction or uses
-- a disposable database. Never run this as a seed or against a hosted database.
insert into public.policy_decisions (code,title,description,required_control)
values ('D05','Fixture collection policy','Fixture only','Fixture only'),
 ('D08','Fixture identity policy','Fixture only','Fixture only'),
 ('D12','Fixture graduate policy','Fixture only','Fixture only') on conflict (code) do nothing;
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


update public.policy_decisions set status='resolved',
 resolved_by_version_id='11000000-0000-0000-0000-000000000001',
 resolved_by='00000000-0000-0000-0000-0000000000a1', resolved_at=now()
 where code='D05';
insert into public.xp_transactions (wallet_id, amount, kind, award_id, policy_version_id, created_by)
select private.ensure_wallet(u), 200, 'contribution_award', a, '11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1'
from (values ('00000000-0000-0000-0000-0000000000b1'::uuid,'34000000-0000-0000-0000-000000000001'::uuid),
 ('00000000-0000-0000-0000-0000000000b2'::uuid,'34000000-0000-0000-0000-000000000002'::uuid)) fixtures(u,a);
insert into public.reward_offer_terms (id,version_number,status,hold_duration,collection_window,cancellation_terms,exchange_rules,drafted_by,approved_by,approved_at)
values ('40000000-0000-0000-0000-000000000019',19,'approved',interval '1 day','Fixture collection','Fixture cancellation','Member agreement required','00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-0000000000c6',now());
insert into public.reward_items (id,name,kind,status,offer_terms_id) values
 ('41000000-0000-0000-0000-000000000019','F19 fixture shirt','merchandise','published','40000000-0000-0000-0000-000000000019');
insert into public.reward_variants (id,item_id,sku,label,vc_price,status,received_qty) values
 ('42000000-0000-0000-0000-000000000019','41000000-0000-0000-0000-000000000019','F19-LAST','Last unit',30,'published',1),
 ('42000000-0000-0000-0000-000000000020','41000000-0000-0000-0000-000000000019','F19-RETRY','Retry option',30,'published',3),
 ('42000000-0000-0000-0000-000000000021','41000000-0000-0000-0000-000000000019','F19-COST','Expensive',101,'published',1);

insert into auth.users(id,email) values('00000000-0000-0000-0000-0000000000c5','checker@test.local');
insert into public.role_grants(user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at)
values('00000000-0000-0000-0000-0000000000c5','rewards_custodian','global','fixture','00000000-0000-0000-0000-0000000000a3','active','00000000-0000-0000-0000-0000000000a1',now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

-- END F20 FIXTURES
select ok(not has_function_privilege('anon','public.record_inventory_delivery(uuid,uuid,integer,integer,integer,text)','execute'),'Anonymous delivery denied');
select ok(not (select prosecdef from pg_proc where oid='public.create_inventory_draft(uuid,text,text,uuid,text,text,integer)'::regprocedure),'Public wrapper uses invoker');
select throws_ok($$select public.create_inventory_draft('50000000-0000-0000-0000-000000000001','PR5-A','Small',p_name=>'Shirt')$$,'42501',null,'Member cannot create drafts');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.create_inventory_draft('50000000-0000-0000-0000-000000000001','PR5-A','Small',p_name=>'Shirt')$$,'Create merchandise draft');
select lives_ok($$select public.create_inventory_draft('50000000-0000-0000-0000-000000000001','PR5-A','Small',p_name=>'Shirt')$$,'Draft retry is idempotent');
select is((select count(*) from public.reward_variants where sku='PR5-A'),1::bigint,'One draft variant');
select is((select available_qty from public.reward_variants where sku='PR5-A'),0,'Draft has no stock');
select ok((select vc_price is null from public.reward_variants where sku='PR5-A'),'Unknown price remains null');
select throws_ok($$select public.create_inventory_draft('50000000-0000-0000-0000-000000000001','OTHER','Small',p_name=>'Shirt')$$,'P5002',null,'Different retry intent denied');
select throws_ok($$select public.create_inventory_draft('50000000-0000-0000-0000-000000000002','PR5-A','Large',p_name=>'Other')$$,'23505',null,'Duplicate SKU rolls back');
select is((select count(*) from public.reward_items where name='Other'),0::bigint,'No orphan item after duplicate SKU');
select lives_ok($$select public.create_inventory_draft('50000000-0000-0000-0000-000000000002','PR5-B','Large',p_item_id=>(select item_id from public.reward_variants where sku='PR5-A'))$$,'Add another size');
select lives_ok($$select public.record_inventory_plan('51000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',100,12.34,'Proposal only')$$,'Record plan');
update public.inventory_plans set proposed_quantity=101 where id='51000000-0000-0000-0000-000000000001';
delete from public.inventory_plans where id='51000000-0000-0000-0000-000000000001';
select is((select proposed_quantity from public.inventory_plans where id='51000000-0000-0000-0000-000000000001'),100,'Staff cannot edit or delete a manual proposal');
select throws_ok($$insert into public.inventory_plans (variant_id,proposed_quantity) values ('50000000-0000-0000-0000-000000000001',100)$$,'42501',null,'Staff must append proposals through the command');
select lives_ok($$select public.record_inventory_plan('51000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',100,12.34,'Proposal only')$$,'Plan retry after rejected mutations');
select throws_ok($$select public.record_inventory_plan('51000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',101,12.34,'Proposal only')$$,'P5002',null,'Changed quantity cannot reuse proposal ID');
select is((select available_qty from public.reward_variants where sku='PR5-A'),0,'Proposed 100 units are unavailable');
select throws_ok($$select public.record_inventory_plan('51000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001',1,1.234)$$,'22023',null,'Do not silently round cost');
select lives_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',10,6,2,'Two damaged; two not accepted')$$,'Record actual delivery');
select lives_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',10,6,2,'Two damaged; two not accepted')$$,'Delivery retry');
select is((select received_qty from public.reward_variants where sku='PR5-A'),0,'Pending check creates no stock');
select throws_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001',1,1,1,'Bad count')$$,'22023',null,'Reject counts above delivered');
select throws_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000001',true,'Self')$$,'42501',null,'Receiver cannot self-check');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select throws_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000001',true,'Finance')$$,'42501',null,'Finance alone cannot check');
select throws_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001',1,1,0,'Finance')$$,'42501',null,'Finance alone cannot receive');
select throws_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000019',25)$$,'P5003',null,'Unreceived stock cannot publish');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000001',null,'Missing decision')$$,'22023',null,'NULL decision denied');
select lives_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000001',true,'  Independent check  ')$$,'Independent custodian confirms');
select lives_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000001',true,'Independent check')$$,'Checker retry adds no stock');
select is((select check_notes from public.inventory_receipts where id='52000000-0000-0000-0000-000000000001'),'Independent check','Direct checker stores normalized notes');
reset role;
select is((select reason from public.audit_events where action='inventory.receipt.confirmed' and entity_id='52000000-0000-0000-0000-000000000001'),'Independent check','Receipt audit uses identical normalized notes');
set local role authenticated;

select results_eq($$select received_qty,quarantined_qty,available_qty from public.reward_variants where sku='PR5-A'$$,$$select 8,2,6$$,'Only accepted units available; damaged units quarantined');
select is((select count(*) from public.stock_movements where receipt_id='52000000-0000-0000-0000-000000000001'),2::bigint,'Exactly receipt and quarantine movements');
select throws_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000001',false,'Reverse')$$,'P5001',null,'Cannot rewrite check decision');
select throws_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000019',25)$$,'P5003',null,'Null price cannot publish');
select lives_ok($$select public.price_inventory_variant('50000000-0000-0000-0000-000000000001',25)$$,'Set positive price');
select throws_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000019',null)$$,'22023',null,'Missing reviewed price cannot publish');
select lives_ok($$select public.price_inventory_variant('50000000-0000-0000-0000-000000000001',50)$$,'Reprice after old publication review');
select throws_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000019',25)$$,'P5004',null,'Stale publication cannot publish a different price');
select throws_ok($$update public.reward_variants set status='published' where sku='PR5-A'$$,'42501',null,'Direct variant write cannot bypass publication review');
select lives_ok($$select public.price_inventory_variant('50000000-0000-0000-0000-000000000001',25)$$,'Return to fixture price for existing handover checks');
select lives_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000019',25)$$,'Publish checked variant');
select is((select status::text from public.reward_variants where sku='PR5-B'),'draft','Other size stays unpublished');
select results_eq($$select * from public.get_inventory_item_totals((select item_id from public.reward_variants where sku='PR5-A'))$$,$$select '8'::text,'0'::text,'0'::text,'2'::text,'6'::text$$,'Item totals include every variant and reconcile with stock counters');
select throws_ok($$select public.price_inventory_variant('50000000-0000-0000-0000-000000000001',30)$$,'P5001',null,'Published price cannot be changed');
select lives_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000019',25)$$,'Publication retry');
select lives_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000002',3,2,1,'Reject fixture')$$,'Second delivery');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000002',false,'Rejected')$$,'Independent rejection');
select is((select received_qty from public.reward_variants where sku='PR5-B'),0,'Rejected delivery adds no stock');
select lives_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001',10,6,2,'Two damaged; two not accepted')$$,'Receiver can recover original receipt after check');
reset role;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';

select throws_ok($$select public.create_inventory_draft('50000000-0000-0000-0000-000000000001','PR5-A','Small',p_name=>'Shirt')$$,'P5002',null,'Draft retry is actor bound');
reset role;
update public.reward_variants set received_qty=2147483647 where sku='PR5-B';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000003','50000000-0000-0000-0000-000000000002',1,1,0,'Capacity check')$$,'Record capacity test receipt');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000003',true,'Overflow')$$,'22003',null,'Overflow rolls back complete check');
select is((select status::text from public.inventory_receipts where id='52000000-0000-0000-0000-000000000003'),'pending_check','Overflow preserves pending receipt');
select is((select count(*) from public.stock_movements where receipt_id='52000000-0000-0000-0000-000000000003'),0::bigint,'Overflow creates no movements');
reset role;
-- Restore the untouched starting stock after the overflow fixture above.
update public.reward_variants set received_qty=0 where sku='PR5-B';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_inventory_delivery('52000000-0000-0000-0000-000000000004','50000000-0000-0000-0000-000000000002',2,2,0,'Large checked stock')$$,'Receive stock for remaining size');
select lives_ok($$select public.price_inventory_variant('50000000-0000-0000-0000-000000000002',30)$$,'Price remaining size');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000004',true,'Independent check for Large')$$,'Independently confirm remaining size');
reset role;
reset role;
update public.role_grants set status='revoked',revoke_reason='Fixture revocation',revoked_at=now(),revoked_by='00000000-0000-0000-0000-0000000000a1' where user_id='00000000-0000-0000-0000-0000000000c5';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.confirm_inventory_receipt('52000000-0000-0000-0000-000000000001',true,'Independent check')$$,'42501',null,'Revoked checker cannot recover using stale authority');

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*) from public.get_inventory_item_totals('41000000-0000-0000-0000-000000000019')),0::bigint,'Members cannot read internal inventory totals');
reset role;

-- Verify the complete PR5-receiving -> PR4-fulfillment integration with real RPCs.
create temporary table pr5_handover(id uuid);
grant all on pr5_handover to authenticated;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok($$insert into pg_temp.pr5_handover select public.reserve_reward_confirmed(v.id,'pr5-received-stock-handover',jsonb_build_object('item',i.name,'variant',v.label,'vc_price',v.vc_price,'terms_version',t.version_number,'hold_duration',t.hold_duration::text,'collection_window',t.collection_window,'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules)) from public.reward_variants v join public.reward_items i on i.id=v.item_id join public.reward_offer_terms t on t.id=i.offer_terms_id where v.id='50000000-0000-0000-0000-000000000001'$$,'Member reserves independently checked PR5 stock through the existing reservation RPC');
select isnt(public.get_owned_reservation_item((select id from pg_temp.pr5_handover)),null::uuid,'PR5 owner can resolve the received item through the scoped lookup');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr5_handover),'50000000-0000-0000-0000-000000000001')$$,'P4006',null,'Legacy PR5 consent cannot omit the displayed version');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr5_handover),'50000000-0000-0000-0000-000000000001',0)$$,'Received stock accepts version-bound exact option consent');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr5_handover),'50000000-0000-0000-0000-000000000001',0)$$,'Received-stock consent retry is idempotent');
select is((select substitute_consent_version from public.reward_reservations where id=(select id from pg_temp.pr5_handover)),1,'Consent retry advances version once before handover');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.mark_reservation_ready((select id from pg_temp.pr5_handover))$$,'Received merchandise can enter the PR4 ready queue');
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr5_handover),'Missing verified option',true)$$,'P4005',null,'PR5 handover cannot omit the verified option');
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr5_handover),'Wrong reviewed size',true,'50000000-0000-0000-0000-000000000002')$$,'P4005',null,'PR5 stock cannot settle against a different verified variant');
select is((select status::text from public.vc_holds where reservation_id=(select id from pg_temp.pr5_handover)),'active','Rejected verified-variant attempts preserve the PR5 VC hold');
select lives_ok($$select public.fulfill_reservation((select id from pg_temp.pr5_handover),'  PR5 handover verified  ',true,'50000000-0000-0000-0000-000000000001')$$,'Independent acknowledged PR4 handover settles PR5 stock');
select is(public.fulfill_reservation((select id from pg_temp.pr5_handover),'retry',true,'50000000-0000-0000-0000-000000000001'),(select debit_transaction_id from public.vc_holds where reservation_id=(select id from pg_temp.pr5_handover)),'PR4 retry recovers the same debit after PR5 receiving');
reset role;
select is((select verification_note from public.reward_reservations where id=(select id from pr5_handover)),'PR5 handover verified','Integrated handover retains the reviewed PR4 note normalization');
select results_eq($$select received_qty,reserved_qty,fulfilled_qty,quarantined_qty,available_qty from public.reward_variants where sku='PR5-A'$$,$$select 8,0,1,2,5$$,'Handover updates fulfilled stock while damaged units remain quarantined');
select is((select count(*) from public.vc_transactions where reservation_id=(select id from pr5_handover)),1::bigint,'Integrated flow posts one final debit');
select is((select count(*) from public.stock_movements where reservation_id=(select id from pr5_handover) and movement='fulfillment'),1::bigint,'Integrated flow issues one physical unit');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select results_eq($$select vc_posted,vc_held,vc_available,xp_total from public.wallet_balances$$,$$select 75::bigint,0::bigint,75::bigint,200::bigint$$,'PR5 receiving plus PR4 fulfillment debits VC only at handover and preserves XP');
reset role;
-- Keep a second reservation active across the terms update.
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select lives_ok($$select public.reserve_reward_confirmed(v.id,'pr5-active-before-rollover',
  jsonb_build_object('item',i.name,'variant',v.label,'vc_price',v.vc_price,'terms_version',t.version_number,
    'hold_duration',t.hold_duration::text,'collection_window',t.collection_window,'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules))
  from public.reward_variants v join public.reward_items i on i.id=v.item_id
  join public.reward_offer_terms t on t.id=i.offer_terms_id where v.sku='PR5-A'$$,'Create an active reservation before rollover');
reset role;

-- Existing reservation predates the rollover. Its snapshot must stay byte-for-byte identical.
create temp table pr5_old_snapshot as select terms_snapshot from public.reward_reservations
  where id=(select id from pr5_handover);
insert into public.reward_offer_terms(id,version_number,hold_duration,collection_window,cancellation_terms,exchange_rules,drafted_by)
values ('40000000-0000-0000-0000-000000000020',20,interval '2 days','New collection','New cancellation','New exchange','00000000-0000-0000-0000-0000000000c4');
select throws_ok($$update public.inventory_plans set notes='Tamper' where id='51000000-0000-0000-0000-000000000001'$$,'P0001',null,'Manual proposal cannot be edited even through a privileged write');
select throws_ok($$delete from public.inventory_plans where id='51000000-0000-0000-0000-000000000001'$$,'P0001',null,'Manual proposal ID cannot be freed by deletion');
select is(to_regprocedure('public.publish_received_merchandise(uuid,uuid)'),null::regprocedure,'Unreviewed legacy publication signature removed');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select throws_ok($$select public.rollover_merchandise_terms((select item_id from public.reward_variants where sku='PR5-A'),
  '40000000-0000-0000-0000-000000000019','40000000-0000-0000-0000-000000000020')$$,'P5003',null,'Cannot move to draft terms');
select lives_ok($$select public.approve_offer_terms('40000000-0000-0000-0000-000000000020')$$,'Approve replacement through normal independent review');
select throws_ok($$update public.reward_items set offer_terms_id='40000000-0000-0000-0000-000000000020'
  where id=(select item_id from public.reward_variants where sku='PR5-A')$$,'42501',null,'Direct write cannot bypass reviewed rollover');
select throws_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000002',
  '40000000-0000-0000-0000-000000000019',30)$$,'P5003',null,'Superseded terms cannot publish a remaining size');
select throws_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000002',
  '40000000-0000-0000-0000-000000000020',30)$$,'P5001',null,'New terms require explicit item rollover');
select lives_ok($$select public.rollover_merchandise_terms((select item_id from public.reward_variants where sku='PR5-A'),
  '40000000-0000-0000-0000-000000000019','40000000-0000-0000-0000-000000000020')$$,'Explicitly move existing item to approved terms');
select lives_ok($$select public.rollover_merchandise_terms((select item_id from public.reward_variants where sku='PR5-A'),
  '40000000-0000-0000-0000-000000000019','40000000-0000-0000-0000-000000000020')$$,'Exact rollover replay is safe');
select lives_ok($$select public.publish_received_merchandise('50000000-0000-0000-0000-000000000002',
  '40000000-0000-0000-0000-000000000020',30)$$,'Remaining size publishes after rollover');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok($$select public.rollover_merchandise_terms('41000000-0000-0000-0000-000000000019',
  '40000000-0000-0000-0000-000000000019','40000000-0000-0000-0000-000000000020')$$,'42501',null,'Member cannot roll over item terms');
select throws_ok($$select public.reserve_reward_confirmed('50000000-0000-0000-0000-000000000002','pr5-after-rollover',
  '{"item":"Shirt","variant":"Large","vc_price":30,"terms_version":19,"hold_duration":"1 day","collection_window":"Fixture collection","cancellation_terms":"Fixture cancellation","exchange_rules":"Member agreement required"}'::jsonb)$$,
  'P1901',null,'Stale member terms cannot create a reservation after rollover');
select lives_ok($$select public.reserve_reward_confirmed(v.id,'pr5-after-rollover',
  jsonb_build_object('item',i.name,'variant',v.label,'vc_price',v.vc_price,'terms_version',t.version_number,
    'hold_duration',t.hold_duration::text,'collection_window',t.collection_window,'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules))
  from public.reward_variants v join public.reward_items i on i.id=v.item_id
  join public.reward_offer_terms t on t.id=i.offer_terms_id where v.sku='PR5-B'$$,'Current terms permit a new reservation');
reset role;
select is((select terms_snapshot from public.reward_reservations where id=(select id from pr5_handover)),
  (select terms_snapshot from pr5_old_snapshot),'Existing reservation keeps original terms');
select is((select terms_snapshot->>'terms_version' from public.reward_reservations where request_id='pr5-active-before-rollover'),'19','Active reservation still observes original terms');
select is((select h.status::text from public.vc_holds h join public.reward_reservations r on r.id=h.reservation_id
  where r.request_id='pr5-active-before-rollover'),'active','Rollover leaves the existing VC hold active');
select is((select terms_snapshot->>'terms_version' from public.reward_reservations where request_id='pr5-after-rollover'),'20','New reservation stores replacement version');
select is((select count(*) from public.audit_events where action='inventory.merchandise.terms_rolled_over'),1::bigint,'Rollover replay produces one audit event');
select * from finish();
rollback;
