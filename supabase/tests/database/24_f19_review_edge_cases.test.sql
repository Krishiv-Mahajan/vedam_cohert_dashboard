begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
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

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into pr4_ids values('review',public.reserve_reward_confirmed('42000000-0000-0000-0000-000000000019','pr4-review-edges',(select snapshot from pg_temp.pr4_snapshots where id='42000000-0000-0000-0000-000000000019')));
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',null)$$,'P4006',null,'Missing consent version fails closed');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',-1)$$,'P4006',null,'Negative version rejected');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',1)$$,'P4006',null,'Future version rejected');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',0)$$,'First A agreement');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',0)$$,'Immediate A retry is idempotent');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000021',1)$$,'Newer B agreement');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',0)$$,'P4006',null,'Delayed A retry cannot overwrite B');
select is((select substitute_variant_id from public.reward_reservations where id=(select id from pg_temp.pr4_ids where name='review')),'42000000-0000-0000-0000-000000000021'::uuid,'B stays recorded');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',2)$$,'Fresh choice may return to A');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000021',1)$$,'P4006',null,'ABA stale B retry rejected');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',0)$$,'P4006',null,'ABA old A request rejected even when target matches');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',2)$$,'Latest A retry accepted');
select is((select substitute_consent_version from public.reward_reservations where id=(select id from pg_temp.pr4_ids where name='review')),3,'Only actual changes advance consent');
select is(public.get_owned_reservation_item((select id from pg_temp.pr4_ids where name='review')),(select item_id from public.reward_variants where id='42000000-0000-0000-0000-000000000019'),'Owner resolves item');
reset role;
update public.reward_variants set status='retired' where id='42000000-0000-0000-0000-000000000019';
set local role authenticated;
select is((select count(*) from public.reward_variants where id='42000000-0000-0000-0000-000000000019'),0::bigint,'RLS hides retired original');
select isnt(public.get_owned_reservation_item((select id from pg_temp.pr4_ids where name='review')),null::uuid,'Owned item survives retired original');
select ok(exists(select 1 from public.reward_variants where item_id=public.get_owned_reservation_item((select id from pg_temp.pr4_ids where name='review')) and status='published' and available_qty>0),'Published sibling readable through member RLS');
select lives_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000021',3)$$,'Replacement remains actionable after original retires');
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}';
select is(public.get_owned_reservation_item((select id from pg_temp.pr4_ids where name='review')),null::uuid,'Peer cannot resolve owned item');
select throws_ok($$select public.agree_to_substitute((select id from pg_temp.pr4_ids where name='review'),'42000000-0000-0000-0000-000000000020',4)$$,'42501',null,'Peer cannot change consent');
set local request.jwt.claims to '{}';
select is(public.get_owned_reservation_item((select id from pg_temp.pr4_ids where name='review')),null::uuid,'Missing subject exposes nothing');
reset role;
select ok(not has_function_privilege('anon','public.get_owned_reservation_item(uuid)','execute'),'Anonymous cannot resolve items');
select is((select count(*) from public.audit_events where action='rewards.reservation.substitute_agreed' and entity_id=(select id from pg_temp.pr4_ids where name='review')),4::bigint,'Rejected and retried consent adds no audit');
select is((select count(*) from public.vc_transactions where reservation_id=(select id from pg_temp.pr4_ids where name='review')),0::bigint,'Agreement does not debit');
select * from finish();
rollback;
