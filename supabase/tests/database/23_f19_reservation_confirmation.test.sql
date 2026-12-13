-- Fixtures and policy resolutions exist only within this rollback transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);
-- BEGIN F19 FIXTURES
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
-- END F19 FIXTURES
create temporary table f19_snapshots as
select v.id, jsonb_build_object('item',i.name,'variant',v.label,'vc_price',v.vc_price,
 'terms_version',t.version_number,'hold_duration',t.hold_duration::text,
 'collection_window',t.collection_window,'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules) snapshot
from public.reward_variants v join public.reward_items i on i.id=v.item_id join public.reward_offer_terms t on t.id=i.offer_terms_id;
grant select on f19_snapshots to authenticated;
select ok(not has_function_privilege('anon','public.reserve_reward_confirmed(uuid,text,jsonb)','EXECUTE'),'Anonymous callers cannot execute confirmation');
select ok(not (select prosecdef from pg_proc where oid='public.reserve_reward_confirmed(uuid,text,jsonb)'::regprocedure),'Exposed wrapper is SECURITY INVOKER');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-staff-request',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'P0001','Only members can reserve rewards','Staff capability alone cannot spend as a member');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-stale-price',jsonb_set((select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'),'{vc_price}','29'))$$,'P1901',null,'Price changes require renewed review');
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-stale-terms',jsonb_set((select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'),'{collection_window}','"Different window"'))$$,'P1901',null,'Changed term contents require renewed review');
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000020','f19-foreign-size',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'P1901',null,'A different option cannot inherit another size confirmation');
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000021','f19-insufficient',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000021'))$$,'P0001','Insufficient available VC','Insufficient balance rejects the entire transaction');
select is((select count(*) from public.reward_reservations),0::bigint,'Failed attempts leave no reservation');
select is((select vc_held from public.wallet_balances),0::bigint,'Failed attempts leave no VC holds');
reset role;
update public.policy_decisions set status='open',resolved_by_version_id=null,resolved_by=null,resolved_at=null where code='D05';
set local role authenticated;
select throws_like($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-policy-block',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'%D05%','Unresolved collection policy fails closed');
reset role;
update public.policy_decisions set status='resolved',resolved_by_version_id='11000000-0000-0000-0000-000000000001',resolved_by='00000000-0000-0000-0000-0000000000a1',resolved_at=now() where code='D05';
update public.policy_decisions set status='resolved',resolved_by_version_id='11000000-0000-0000-0000-000000000001',resolved_by='00000000-0000-0000-0000-0000000000a1',resolved_at=now() where code='D12';
update public.cohort_memberships set status='graduated',graduated_at=now() where user_id='00000000-0000-0000-0000-0000000000b2';
update public.policy_decisions set status='open',resolved_by_version_id=null,resolved_by=null,resolved_at=null where code='D12';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_like($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-grad-blocked',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'%D12%','Graduated members still require approved D12 policy');
reset role;
update public.policy_decisions set status='resolved',resolved_by_version_id='11000000-0000-0000-0000-000000000001',resolved_by='00000000-0000-0000-0000-0000000000a1',resolved_at=now() where code='D12';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select lives_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-success-request',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'Eligible member reserves one received unit');
select results_eq($$select vc_posted,vc_held,vc_available,xp_total from public.wallet_balances$$,$$ values (100::bigint,30::bigint,70::bigint,200::bigint)$$,'VC is held without debit; XP remains unchanged');
select is(public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-success-request',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019')),(select id from public.reward_reservations where request_id='f19-success-request'),'Retry returns the original receipt even when sold out');
select is((select count(*) from public.vc_holds),1::bigint,'Retry never duplicates the hold');
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000020','f19-success-request',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000020'))$$,'P1902',null,'Request ID cannot be reused for another intent');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-success-request',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'42501',null,'Another account cannot recover the original receipt');
select is((select count(*) from public.reward_reservations),0::bigint,'Peer reservation history is private under RLS');
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-second-member',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'P0001','Sold out','A second member cannot reserve the already held last unit');
reset role;
select is((select reserved_qty from public.reward_variants where sku='F19-LAST'),1,'Stock has exactly one reserved unit');
select is((select count(*) from public.stock_movements where movement='reservation'),1::bigint,'One stock reservation movement is recorded');
select is((select count(*) from public.vc_transactions where kind='redemption_debit'),0::bigint,'Confirmation never posts a final debit');
update public.reward_variants set vc_price=35 where sku='F19-LAST';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is(public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-success-request',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019')),(select id from public.reward_reservations where request_id='f19-success-request'),'A committed receipt preserves its original price after catalogue changes');
reset role;
update public.cohort_memberships set status='paused' where user_id='00000000-0000-0000-0000-0000000000b1';
set local role authenticated;
select lives_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','f19-success-request',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'))$$,'Paused member may recover an existing receipt without creating a new hold');
select throws_ok($$select public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000020','f19-paused-fresh',(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000020'))$$,'P0001','Only members can reserve rewards','Paused membership cannot create a new reservation');
select is((select terms_snapshot from public.reward_reservations where request_id='f19-success-request'),(select snapshot from pg_temp.f19_snapshots where id='42000000-0000-0000-0000-000000000019'),'Stored receipt contains the exact agreed price and terms');
select * from finish();
rollback;
