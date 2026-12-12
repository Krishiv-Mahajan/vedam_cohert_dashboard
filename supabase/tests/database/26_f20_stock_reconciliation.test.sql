begin;
create extension if not exists pgtap with schema extensions;
select plan(101);
-- BEGIN PR6 FIXTURES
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

insert into auth.users(id,email) values('00000000-0000-0000-0000-0000000000c5','checker6@test.local');
insert into public.role_grants(user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at)
values('00000000-0000-0000-0000-0000000000c5','rewards_custodian','global','Fixture','00000000-0000-0000-0000-0000000000a3','active','00000000-0000-0000-0000-0000000000a1',now());
create temporary table pr6_ids(name text primary key,id uuid);
grant all on pr6_ids to authenticated;

-- END PR6 FIXTURES
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000001','42000000-0000-0000-0000-000000000020',2,'Physical count',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'42501',null,'Members cannot count stock');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_inventory_delivery('62000000-0000-4000-8000-000000000001','42000000-0000-0000-0000-000000000020',10,8,2,'Quality inspection')$$,'Prepare receipt through PR5');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.confirm_inventory_receipt('62000000-0000-4000-8000-000000000001',true,'Independent check')$$,'Confirm received and quarantined units');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok($$insert into pr6_ids values('held',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000020','pr6-held-request','{"item":"F19 fixture shirt","variant":"Retry option","vc_price":30,"terms_version":19,"hold_duration":"1 day","collection_window":"Fixture collection","cancellation_terms":"Fixture cancellation","exchange_rules":"Member agreement required"}'))$$,'Reserve one unit before mismatch');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select lives_ok($$insert into pr6_ids values('substitute_only',public.reserve_reward(
 '42000000-0000-0000-0000-000000000019','pr6-substitute-only'))$$,'Member holds the last original unit');
select lives_ok($$select public.agree_to_substitute((select id from pr6_ids where name='substitute_only'),
 '42000000-0000-0000-0000-000000000020',0)$$,'Member agrees to the alternate while it is available');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000001','42000000-0000-0000-0000-000000000020',12,'One unit missing',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'Record mismatched physical count including held and quarantined units');
select is((select reconciliation_blocked from public.reward_variants where sku='F19-RETRY'),true,'Mismatch suspends affected stock');
select lives_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000001','42000000-0000-0000-0000-000000000020',12,'One unit missing',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'Retry returns existing count');
select throws_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000001','42000000-0000-0000-0000-000000000020',11,'One unit missing',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'P6003',null,'A request ID cannot change the count');
select throws_ok($$select public.mark_reservation_ready((select id from pr6_ids where name='held'))$$,'P6006',null,'Mismatch blocks preparation');
select throws_ok($$select public.fulfill_reservation((select id from pr6_ids where name='held'),'Verified',true,'42000000-0000-0000-0000-000000000020')$$,'P6006',null,'Mismatch blocks handover without debit');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select count(*) from public.reward_variants where sku='F19-RETRY'),0::bigint,'Member RLS hides suspended variants');
select throws_ok($$select public.agree_to_substitute((select id from pr6_ids where name='held'),'42000000-0000-0000-0000-000000000020',0)$$,'P6006',null,'Version-bound consent cannot bypass suspended original stock');
select throws_ok($$select public.agree_to_substitute((select id from pr6_ids where name='held'),'42000000-0000-0000-0000-000000000021',0)$$,'P6006',null,'Changing option cannot evade reconciliation of held stock');
select is((select substitute_consent_version from public.reward_reservations where id=(select id from pr6_ids where name='held')),0,'Blocked consent does not advance its version');
select is((select status::text from public.vc_holds where reservation_id=(select id from pr6_ids where name='held')),'active','Blocked consent preserves the real VC hold');

select throws_ok($$select public.reserve_reward('42000000-0000-0000-0000-000000000020','pr6-suspended-request')$$,'P6006',null,'No new reservation may use suspended stock');
reset role;
select is((select count(*) from public.vc_transactions where kind='redemption_debit'),0::bigint,'Blocked handover posts no debit');
select is((select status::text from public.vc_holds where reservation_id=(select id from pr6_ids where name='held')),'active','Mismatch keeps VC held until explicit cancellation');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(public.get_reservation_stock_suspension((select id from pr6_ids where name='held')),true,'Owner sees the suspension without private count evidence');
select is(public.get_original_reservation_stock_suspension((select id from pr6_ids where name='held')),true,'Original held stock is suspended');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok($$select public.get_reservation_stock_suspension((select id from pr6_ids where name='held'))$$,'42501',null,'Peer cannot inspect another reservation suspension');
select throws_ok($$select public.get_original_reservation_stock_suspension((select id from pr6_ids where name='held'))$$,'42501',null,'Peer cannot inspect original-stock suspension');
select is(public.get_original_reservation_stock_suspension((select id from pr6_ids where name='substitute_only')),false,'Original stock remains valid when only the substitute is suspended');
select lives_ok($$select public.agree_to_substitute((select id from pr6_ids where name='substitute_only'),
 '42000000-0000-0000-0000-000000000019',1)$$,'Member can switch back to the original already-held unit');
select is(public.get_reservation_stock_suspension((select id from pr6_ids where name='substitute_only')),false,'Returning to the original clears reservation suspension');

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select is(public.get_reservation_stock_suspension((select id from pr6_ids where name='held')),true,'Global inventory checker can inspect the operational gate');
reset role;

set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000001','Self check')$$,'42501',null,'Count author cannot self-check');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000001','Still missing')$$,'P6005',null,'Unresolved discrepancy cannot be cleared');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000001','42000000-0000-0000-0000-000000000020','count_correction',-1,'Correct independently counted shortage',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'),'60000000-0000-4000-8000-000000000001')$$,'Create adjustment with canonical F38 request');
select lives_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000001','42000000-0000-0000-0000-000000000020','count_correction',-1,'Correct independently counted shortage',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'),'60000000-0000-4000-8000-000000000001')$$,'Retry never duplicates F38 submission');
select is((select count(*) from public.approval_requests where subject_table='stock_adjustments' and subject_id='61000000-0000-4000-8000-000000000001'),1::bigint,'Exactly one shared F38 request');
select throws_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000001',true,'Self')$$,'42501',null,'Requester cannot apply own adjustment');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000001',true,'Not yet approved')$$,'P6004',null,'Stock adjustment waits for approved F38 request');
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000001'),1,'approved','Independent stock exception approval')$$,'Use existing F38 approval route');
select lives_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000001',true,'Independent count correction')$$,'Checker applies approved correction');
select lives_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000001',true,'Independent count correction')$$,'Retry cannot duplicate correction');
select is((select count(*) from public.stock_movements where adjustment_id='61000000-0000-4000-8000-000000000001'),1::bigint,'One correction movement');
select throws_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000001',false,'Rewrite')$$,'P6001',null,'Checked outcome cannot be rewritten');
select is((select reconciliation_blocked from public.reward_variants where sku='F19-RETRY'),true,'Applying adjustment does not silently clear the count gate');
select lives_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000001','Independent physical reconciliation')$$,'Independent count checker closes matching count');
select lives_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000001','Independent physical reconciliation')$$,'Reconciliation retry is idempotent');
select is((select reconciliation_blocked from public.reward_variants where sku='F19-RETRY'),false,'Verified reconciliation re-enables stock');
select is(public.get_reservation_stock_suspension((select id from pr6_ids where name='held')),false,'Verified reconciliation clears the owner-visible gate');
select results_eq($$select received_qty,reserved_qty,fulfilled_qty,quarantined_qty,available_qty from public.reward_variants where sku='F19-RETRY'$$,$$select 12,1,0,2,9$$,'Stock counts reconcile without consuming reserved or quarantined units');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000002','42000000-0000-0000-0000-000000000020','quarantine',2,'Documented quarantine',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'Request quarantine');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000002'),1,'approved','Independent signoff')$$,'F38 approves quarantine');
select lives_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000002',true,'Independent stock check')$$,'Apply quarantine');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000003','42000000-0000-0000-0000-000000000020','release_quarantine',1,'Documented release_quarantine',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'Request release_quarantine');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000003'),1,'approved','Independent signoff')$$,'F38 approves release_quarantine');
select lives_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000003',true,'Independent stock check')$$,'Apply release_quarantine');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000004','42000000-0000-0000-0000-000000000020','write_off_quarantined',1,'Documented write_off_quarantined',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'Request write_off_quarantined');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000004'),1,'approved','Independent signoff')$$,'F38 approves write_off_quarantined');
select lives_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000004',true,'Independent stock check')$$,'Apply write_off_quarantined');
select results_eq($$select received_qty,reserved_qty,fulfilled_qty,quarantined_qty,available_qty from public.reward_variants where sku='F19-RETRY'$$,$$select 11,1,0,2,8$$,'Quarantine release and write-off have distinct counter effects');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok($$select public.release_reservation((select id from pr6_ids where name='held'),'cancelled','Explicit member cancellation')$$,'Member can explicitly release the preserved hold');
select results_eq($$select vc_posted,vc_held,vc_available,xp_total from public.wallet_balances$$,$$select 100::bigint,0::bigint,100::bigint,200::bigint$$,'Reconciliation neither spends VC nor alters XP');
reset role;
select ok(not has_function_privilege('anon','public.record_stock_count(uuid,uuid,integer,text,jsonb,uuid)','execute'),'Anonymous count commands are not callable');
select ok(not has_function_privilege('authenticated','private.stock_snapshot(public.reward_variants)','execute'),'Internal snapshot helper is not an authenticated command');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select throws_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000002','42000000-0000-0000-0000-000000000020',10,'Finance count',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'42501',null,'Finance cannot impersonate a custodian counter');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$insert into public.stock_adjustments(variant_id,adjustment_type,quantity,reason,requested_by) values('42000000-0000-0000-0000-000000000020','quarantine',1,'Direct API','00000000-0000-0000-0000-0000000000c4')$$,'42501',null,'Direct API adjustment inserts are denied');
select throws_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000002','42000000-0000-0000-0000-000000000020',10,'Stale','{}'::jsonb)$$,'P6002',null,'Stale count snapshots fail closed');
select lives_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000002','42000000-0000-0000-0000-000000000020',10,'Refreshed physical count',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'Record another mismatch');
select throws_ok($$update public.reward_variants set reconciliation_blocked=false where id='42000000-0000-0000-0000-000000000020'$$,'42501',null,'Direct API cannot clear count suspension');
select throws_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000005','42000000-0000-0000-0000-000000000020','count_correction',-2,'Wrong difference',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'),'60000000-0000-4000-8000-000000000002')$$,'22023',null,'Count corrections must equal the physical difference');
select lives_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000005','42000000-0000-0000-0000-000000000020','count_correction',-1,'Count difference',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'),'60000000-0000-4000-8000-000000000002')$$,'Prepare count-linked adjustment');
select throws_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000005'),1,'approved','Self approval')$$,'42501',null,'F38 requester must recuse');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select throws_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000005'),1,'approved','Finance')$$,'42501',null,'F38 stock approval remains with its designated custodian');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000005',null,'No decision')$$,'22023',null,'NULL stock decision cannot bypass checks');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
insert into pr6_ids values('unrelated',public.submit_approval_request('stock_exception','Other stock exception',null,null,'{}','stock_adjustments','ffffffff-ffff-4fff-8fff-ffffffffffff'));
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from pr6_ids where name='unrelated'),1,'approved','Other independent approval')$$,'Prepare unrelated approved F38 request');
reset role;insert into pr6_ids select 'original-approval',approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000005';update public.stock_adjustments set approval_request_id=(select id from pr6_ids where name='unrelated') where id='61000000-0000-4000-8000-000000000005';
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000005',true,'Wrong approval link')$$,'P6004',null,'Wrong subject or payload approval cannot be reused');
reset role;update public.stock_adjustments set approval_request_id=(select id from pr6_ids where name='original-approval') where id='61000000-0000-4000-8000-000000000005';
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000005'),1,'approved','Independent approval')$$,'Approve original source request');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_inventory_delivery('62000000-0000-4000-8000-000000000002','42000000-0000-0000-0000-000000000020',1,1,0,'Delivery after count')$$,'Receive more stock after the physical observation');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.confirm_inventory_receipt('62000000-0000-4000-8000-000000000002',true,'Checked later receipt')$$,'Later receipt changes physical stock');
select throws_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000005',true,'Stale approval')$$,'P6002',null,'Changed stock requires fresh count and approval');
select throws_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000002','Stale count')$$,'P6002',null,'External receipts invalidate the count observation');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000003','42000000-0000-0000-0000-000000000020',12,'Recount after delivery',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'),'60000000-0000-4000-8000-000000000002')$$,'Supersede with a fresh physical observation');
select is((select reconciliation_blocked from public.reward_variants where sku='F19-RETRY'),true,'A replacement count does not silently remove suspension');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select throws_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000002','Old count')$$,'P6001',null,'Superseded counts cannot reconcile');
select lives_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000003','Independent refreshed count')$$,'Independent checker confirms the fresh matching count');
select is((select reconciliation_blocked from public.reward_variants where sku='F19-RETRY'),false,'Only verified refreshed count reopens availability');
select lives_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000005',false,'  Stale request rejected  ')$$,'Independent checker may reject stale request without applying stock');
select lives_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000005',false,'Stale request rejected')$$,'Rejection retry preserves normalized outcome');
select is((select check_notes from public.stock_adjustments where id='61000000-0000-4000-8000-000000000005'),'Stale request rejected','Checker notes are normalized');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.request_stock_adjustment('61000000-0000-4000-8000-000000000006','42000000-0000-0000-0000-000000000020','quarantine',100,'Too many suspect units',(select jsonb_build_object('received_qty',received_qty,'reserved_qty',reserved_qty,'fulfilled_qty',fulfilled_qty,'quarantined_qty',quarantined_qty) from public.reward_variants where sku='F19-RETRY'))$$,'Propose a quantity for independent review');
set local role authenticated;set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.stock_adjustments where id='61000000-0000-4000-8000-000000000006'),1,'approved','Independent signoff')$$,'F38 approves proposal but does not override stock capacity');
select throws_ok($$select public.decide_stock_adjustment('61000000-0000-4000-8000-000000000006',true,'Capacity check')$$,'P6005',null,'Approved requests cannot create negative available stock');
select is((select status::text from public.stock_adjustments where id='61000000-0000-4000-8000-000000000006'),'pending_check','Failed application leaves request awaiting a valid check');
reset role;
select is((select count(*) from public.vc_transactions where kind='redemption_debit'),0::bigint,'All inventory operations leave final VC debit untouched');
-- PR5's reviewed-price publish and item rollover must compose with the PR6 gate.
insert into public.reward_offer_terms(id,version_number,hold_duration,collection_window,cancellation_terms,exchange_rules,drafted_by)
values ('40000000-0000-0000-0000-000000000020',20,interval '2 days','Updated collection','Updated cancellation','Updated exchange','00000000-0000-0000-0000-0000000000c4');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.create_inventory_draft('63000000-0000-4000-8000-000000000001','PR6-ROLL','Rollover draft',
  p_item_id=>'41000000-0000-0000-0000-000000000019',p_vc_price=>25)$$,'Draft a remaining size for the published item');
select lives_ok($$select public.record_inventory_delivery('62000000-0000-4000-8000-000000000006','63000000-0000-4000-8000-000000000001',2,2,0,'New size delivery')$$,'Record checked stock for the remaining size');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.confirm_inventory_receipt('62000000-0000-4000-8000-000000000006',true,'Independent check')$$,'Independently confirm remaining stock');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000005','63000000-0000-4000-8000-000000000001',1,'One unit unaccounted for',
  '{"received_qty":2,"reserved_qty":0,"fulfilled_qty":0,"quarantined_qty":0}')$$,'Suspend the draft size on a count discrepancy');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select lives_ok($$select public.approve_offer_terms('40000000-0000-0000-0000-000000000020')$$,'Independently approve replacement terms');
select lives_ok($$select public.rollover_merchandise_terms('41000000-0000-0000-0000-000000000019',
  '40000000-0000-0000-0000-000000000019','40000000-0000-0000-0000-000000000020')$$,'Rollover can change item terms while a size stays suspended');
select is((select reconciliation_blocked from public.reward_variants where sku='PR6-ROLL'),true,'Rollover leaves the suspension in place');
select throws_ok($$select public.publish_received_merchandise('63000000-0000-4000-8000-000000000001',
  '40000000-0000-0000-0000-000000000020',25)$$,'P6006',null,'Even an exact reviewed price and approved terms cannot publish suspended stock');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.record_stock_count('60000000-0000-4000-8000-000000000006','63000000-0000-4000-8000-000000000001',2,'Refreshed physical observation',
  '{"received_qty":2,"reserved_qty":0,"fulfilled_qty":0,"quarantined_qty":0}','60000000-0000-4000-8000-000000000005')$$,'Record the corrected physical observation');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c5","role":"authenticated"}';
select lives_ok($$select public.reconcile_stock_count('60000000-0000-4000-8000-000000000006','Independent physical confirmation')$$,'Independent reconciliation clears the gate');
select lives_ok($$select public.publish_received_merchandise('63000000-0000-4000-8000-000000000001',
  '40000000-0000-0000-0000-000000000020',25)$$,'Publish with current reviewed price after reconciliation');
reset role;
select * from finish();
rollback;
