-- F19 PR4: transaction-local real membership/award/stock fixtures only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(71);
-- BEGIN PR4 FIXTURES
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
-- END PR4 FIXTURES
create temporary table pr4_snapshots as select v.id,jsonb_build_object(
 'item',i.name,'variant',v.label,'vc_price',v.vc_price,'terms_version',t.version_number,
 'hold_duration',t.hold_duration::text,'collection_window',t.collection_window,
 'cancellation_terms',t.cancellation_terms,'exchange_rules',t.exchange_rules) snapshot
 from public.reward_variants v join public.reward_items i on i.id=v.item_id
 join public.reward_offer_terms t on t.id=i.offer_terms_id;
grant select on pr4_snapshots to authenticated;
create temporary table pr4_ids(name text primary key,id uuid);
grant select,insert on pr4_ids to authenticated;
select ok(not has_function_privilege('anon','public.fulfill_reservation(uuid,text,boolean,uuid)','EXECUTE'),'Anonymous handover is not callable');
select ok(not has_function_privilege('anon','public.agree_to_substitute(uuid,uuid,integer)','EXECUTE'),'Anonymous substitution agreement is not callable');
select ok(not has_function_privilege('anon','public.mark_reservation_ready(uuid)','EXECUTE'),'Anonymous preparation is not callable');
select ok(not has_function_privilege('anon','public.release_reservation(uuid,public.reservation_status,text)','EXECUTE'),'Anonymous release is not callable');
set local role authenticated;
set local request.jwt.claims to '{"role":"authenticated"}';
select throws_ok($$select public.agree_to_substitute('00000000-0000-0000-0000-000000000019','42000000-0000-0000-0000-000000000020',0)$$,'42501',null,'A missing JWT subject cannot bypass owner consent');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into pr4_ids values('cancel',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','pr4-cancel-request',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000019')));
select throws_ok($$select public.mark_reservation_ready((select id from pg_temp.pr4_ids where name='cancel'))$$,'42501',null,'Members cannot prepare stock as custodians');
select throws_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='cancel'),'expired','too early')$$,'42501',null,'Members cannot expire holds themselves');
select throws_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='cancel'),'failed','failed')$$,'42501',null,'Members cannot record staff handover failure');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select throws_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='cancel'),'cancelled','peer')$$,'42501',null,'Members cannot cancel peer holds');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='cancel'),'42000000-0000-0000-0000-000000000020',0)$$,'42501',null,'Peer substitution agreement is denied');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='cancel'),'cancelled',' ')$$,'22023',null,'Blank reasons are rejected');
select lives_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='cancel'),'cancelled','Changed plans')$$,'Owner cancels and releases together');
select lives_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='cancel'),'cancelled','Retry reason ignored')$$,'Repeated cancellation is idempotent');
select is((select vc_available from public.wallet_balances),100::bigint,'Cancellation restores the original available VC');
reset role;
select is((select available_qty from public.reward_variants where sku='F19-LAST'),1,'Cancellation restores the reserved unit');
select is((select count(*) from public.stock_movements where reservation_id=(select id from pr4_ids where name='cancel') and movement='reservation_release'),1::bigint,'Repeat cancellation creates one release movement');
select is((select close_reason from public.reward_reservations where id=(select id from pr4_ids where name='cancel')),'Changed plans','Retry does not overwrite the original reason');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into pr4_ids values('handover',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000020','pr4-handover-request',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000020')));
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c6","role":"authenticated"}';
select throws_ok($$select public.mark_reservation_ready((select id from pg_temp.pr4_ids where name='handover'))$$,'42501',null,'Finance permission alone cannot prepare handover');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}';
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='handover'),'checked',true,'42000000-0000-0000-0000-000000000020')$$,'42501',null,'Platform administration is not custodian authority');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.mark_reservation_ready((select id from pg_temp.pr4_ids where name='handover'))$$,'Custodian marks ready for collection');
select lives_ok($$select public.mark_reservation_ready((select id from pg_temp.pr4_ids where name='handover'))$$,'Repeated ready notification is idempotent');
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='handover'),'checked',false,'42000000-0000-0000-0000-000000000020')$$,'22023',null,'False acknowledgment cannot settle a hold');
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='handover'),'checked',null,'42000000-0000-0000-0000-000000000020')$$,'22023',null,'NULL cannot bypass member acknowledgment');
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='handover'),' ',true,'42000000-0000-0000-0000-000000000020')$$,'22023',null,'Handover requires a nonempty verification note');

select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='handover'),'checked',true)$$,'P4005',null,'Omitting the verified option cannot bypass the guard');
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='handover'),'checked',true,null)$$,'P4005',null,'NULL verified option fails closed');
select lives_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='handover'),'  Member verified; acknowledged  ',true,'42000000-0000-0000-0000-000000000020')$$,'Independent acknowledged handover settles the hold');
select is((select verification_note from public.reward_reservations where id=(select id from pr4_ids where name='handover')),'Member verified; acknowledged','Direct RPC stores trimmed verification notes');
reset role;
select is((select reason from public.audit_events where action='rewards.reservation.fulfilled' and entity_id=(select id from pr4_ids where name='handover')),'Member verified; acknowledged','Audit reason uses the same normalized verification note');
set local role authenticated;
select throws_ok($$select public.fulfill_reservation('ffffffff-ffff-4fff-8fff-ffffffffffff','checked',true,'42000000-0000-0000-0000-000000000019')$$,'P4001','Reservation unavailable','Missing reservation returns the mapped lifecycle error without identifiers');
select is(public.fulfill_reservation((select id from pr4_ids where name='handover'),'retry',true,'42000000-0000-0000-0000-000000000020'),(select debit_transaction_id from public.vc_holds where reservation_id=(select id from pr4_ids where name='handover')),'Repeated fulfillment returns the original debit');
select throws_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='handover'),'failed','late failure')$$,'P4001',null,'Fulfillment cannot be released as an unfulfilled hold');
reset role;
select is((select count(*) from public.audit_events where action='rewards.reservation.ready' and entity_id=(select id from pr4_ids where name='handover')),1::bigint,'Ready retries do not duplicate audit events');
select is((select count(*) from public.vc_transactions where reservation_id=(select id from pr4_ids where name='handover')),1::bigint,'Handover creates exactly one debit');
select is((select status::text from public.vc_holds where reservation_id=(select id from pr4_ids where name='handover')),'converted','Handover converts the recorded hold');
select is((select sum(amount) from public.xp_transactions),400::bigint,'Spending VC never spends XP');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into pr4_ids values('expire',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','pr4-expire-request',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000019')));
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='expire'),'expired','early')$$,'P4002',null,'Custodian cannot expire a future deadline');
reset role;
update public.reward_reservations set expires_at=now()-interval '1 minute' where id=(select id from pr4_ids where name='expire');
set local role authenticated;
select throws_ok($$select public.mark_reservation_ready((select id from pg_temp.pr4_ids where name='expire'))$$,'P4002',null,'Expired requests cannot become ready');
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='expire'),'checked',true,'42000000-0000-0000-0000-000000000019')$$,'P4002',null,'Past-deadline handover cannot debit VC');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='expire'),'42000000-0000-0000-0000-000000000020',0)$$,'P4002',null,'Expired requests cannot add substitute consent');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='expire'),'expired','Deadline passed')$$,'Custodian releases expired stock and VC');
select lives_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='expire'),'expired','retry')$$,'Repeated expiry does not release twice');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select is((select vc_available from public.wallet_balances),70::bigint,'Expiry restores available VC without refunding an earlier fulfilled debit');
insert into pr4_ids values('substitute',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','pr4-substitute-request',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000019')));
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='substitute'),'42000000-0000-0000-0000-000000000021',0)$$,'42501',null,'Custodian cannot supply member consent');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='substitute'),'42000000-0000-0000-0000-000000000099',0)$$,'P4004',null,'Missing option cannot replace the selected size');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='substitute'),'42000000-0000-0000-0000-000000000021',0)$$,'Only the owner agrees to an exact available substitute');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='substitute'),'42000000-0000-0000-0000-000000000021',0)$$,'Same-option agreement retry preserves the original consent');
reset role;
select is((select count(*) from public.audit_events where action='rewards.reservation.substitute_agreed' and entity_id=(select id from pr4_ids where name='substitute')),1::bigint,'Substitution consent is auditable without duplicate events');
select results_eq($$select reserved_qty,fulfilled_qty from public.reward_variants where sku='F19-COST'$$,$$ values (0,0)$$,'Agreement alone does not reserve or fulfill the substitute');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='substitute'),'Verified original before member changed it',true,'42000000-0000-0000-0000-000000000019')$$,'P4005',null,'Changing original to substitute invalidates the custodian review');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='substitute'),'42000000-0000-0000-0000-000000000020',1);
select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='substitute'),'42000000-0000-0000-0000-000000000021',2);
reset role;
create temporary table pr4_stale_snapshot as
select (select to_jsonb(r) from public.reward_reservations r where id=(select id from pr4_ids where name='substitute')) reservation,
 (select to_jsonb(h) from public.vc_holds h where reservation_id=(select id from pr4_ids where name='substitute')) hold,
 (select jsonb_agg(to_jsonb(v) order by id) from public.reward_variants v) stock,
 (select count(*) from public.vc_transactions) debits,
 (select count(*) from public.stock_movements) movements,
 (select count(*) from public.audit_events) audits;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='substitute'),'Verified previous substitute',true,'42000000-0000-0000-0000-000000000020')$$,'P4005',null,'Changing one substitute to another invalidates the verified option');
reset role;
select is((select to_jsonb(r) from public.reward_reservations r where id=(select id from pr4_ids where name='substitute')),(select reservation from pr4_stale_snapshot),'Stale handover preserves the entire reservation');
select is((select to_jsonb(h) from public.vc_holds h where reservation_id=(select id from pr4_ids where name='substitute')),(select hold from pr4_stale_snapshot),'Stale handover preserves the active VC hold');
select is((select jsonb_agg(to_jsonb(v) order by id) from public.reward_variants v),(select stock from pr4_stale_snapshot),'Stale handover preserves all stock counters');
select is((select count(*) from public.vc_transactions),(select debits from pr4_stale_snapshot),'Stale handover posts no debit');
select is((select count(*) from public.stock_movements),(select movements from pr4_stale_snapshot),'Stale handover records no stock movement');
select is((select count(*) from public.audit_events),(select audits from pr4_stale_snapshot),'Stale handover records no fulfillment audit');

update public.reward_variants set quarantined_qty=1 where sku='F19-COST';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='substitute'),'checked',true,'42000000-0000-0000-0000-000000000021')$$,'P4004',null,'Substitute availability is rechecked under lock at handover');
reset role;
select is((select status::text from public.vc_holds where reservation_id=(select id from pr4_ids where name='substitute')),'active','Unavailable substitute leaves the original hold intact');
update public.reward_variants set quarantined_qty=0 where sku='F19-COST';
set local role authenticated;
select lives_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='substitute'),'Verified agreed substitute',true,'42000000-0000-0000-0000-000000000021')$$,'Confirmed substitute is fulfilled after stock recovery');
reset role;
select is((select amount from public.vc_transactions where reservation_id=(select id from pr4_ids where name='substitute')),-30,'Substitution retains the agreed reservation VC price');
set local role authenticated;
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='substitute'),'Stale retry',true,'42000000-0000-0000-0000-000000000020')$$,'P4005',null,'Completed retry must match the actually issued variant');
select is(public.fulfill_reservation((select id from pg_temp.pr4_ids where name='substitute'),'Same verified retry',true,'42000000-0000-0000-0000-000000000021'),(select debit_transaction_id from public.vc_holds where reservation_id=(select id from pg_temp.pr4_ids where name='substitute')),'Correct verified retry returns the original debit');
reset role;

select is((select available_qty from public.reward_variants where sku='F19-LAST'),1,'Substitute handover releases the original unit');
select is((select fulfilled_qty from public.reward_variants where sku='F19-COST'),1,'Exactly the agreed substitute is issued');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into pr4_ids values('failure',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','pr4-failure-request',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000019')));
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select lives_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='failure'),'failed','Handover failed')$$,'Failed handover releases both holds');
select lives_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='failure'),'failed','retry')$$,'Failed-handover retry is idempotent');
reset role;
insert into public.role_grants(user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at)
values('00000000-0000-0000-0000-0000000000b1','rewards_custodian','global','PR4 dual-role fixture','00000000-0000-0000-0000-0000000000a3','active','00000000-0000-0000-0000-0000000000a1',now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into pr4_ids values('self',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','pr4-self-request',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000019')));
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='self'),'self',true,'42000000-0000-0000-0000-000000000019')$$,'42501',null,'Dual-role members cannot fulfill their own reservation');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select public.release_reservation((select id from pr4_ids where name='self'),'cancelled','Fixture cleanup');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into pr4_ids values('inconsistent',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','pr4-inconsistent-request',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000019')));
reset role;
update public.vc_holds set status='released',closed_at=now() where reservation_id=(select id from pr4_ids where name='inconsistent');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c4","role":"authenticated"}';
select throws_ok($$select public.fulfill_reservation((select id from pg_temp.pr4_ids where name='inconsistent'),'checked',true,'42000000-0000-0000-0000-000000000019')$$,'P4003',null,'Inconsistent hold cannot cause an extra debit');
select throws_ok($$select public.release_reservation((select id from pg_temp.pr4_ids where name='inconsistent'),'failed','reconcile')$$,'P4003',null,'Inconsistent hold requires reconciliation instead of false release success');
reset role;
select is((select count(*) from public.vc_transactions where kind='redemption_debit'),2::bigint,'Only the two acknowledged handovers posted debits');
select * from finish();
rollback;
