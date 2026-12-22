begin;
create extension if not exists pgtap schema extensions;
select plan(44);
-- Fixture Users & Profiles
insert into auth.users (id, email) values
  ('44000000-0000-0000-0000-000000000001', 'alice.f38@test.local'),
  ('44000000-0000-0000-0000-000000000002', 'bob.f38@test.local'),
  ('44000000-0000-0000-0000-000000000003', 'carol.f38@test.local'),
  ('44000000-0000-0000-0000-000000000004', 'david.f38@test.local'),
  ('44000000-0000-0000-0000-000000000005', 'eve.f38@test.local'),
  ('44000000-0000-0000-0000-000000000006', 'frank.f38@test.local')
on conflict (id) do nothing;

insert into public.profiles (id, full_name, display_name) values
  ('44000000-0000-0000-0000-000000000001', 'Alice Learner', 'Alice'),
  ('44000000-0000-0000-0000-000000000002', 'Bob Custodian 1', 'Bob C1'),
  ('44000000-0000-0000-0000-000000000003', 'Carol Custodian 2', 'Carol C2'),
  ('44000000-0000-0000-0000-000000000004', 'David Mentor', 'David M'),
  ('44000000-0000-0000-0000-000000000005', 'Eve Finance Lead', 'Eve FL'),
  ('44000000-0000-0000-0000-000000000006', 'Frank Governance', 'Frank Gov')
on conflict (id) do update set full_name = excluded.full_name;

-- Fixture Cohort
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, status)
values ('22000000-0000-0000-0000-000000000001', 'F38-C1', 'F38 Approvals Cohort', 1, array[1, 2]::smallint[], 'draft')
on conflict (id) do nothing;

-- Role Grants:
-- Bob: rewards_custodian (global)
-- Carol: rewards_custodian (global)
-- David: mentor (cohort 2200...01)
-- Eve: finance_lead (global)
-- Frank: governance (global)
insert into public.role_grants (id, user_id, role, scope_type, scope_id, status, requested_by, decided_by, decided_at, reason) values
  ('44100000-0000-0000-0000-000000000002', '44000000-0000-0000-0000-000000000002', 'rewards_custodian', 'global', null, 'active', '44000000-0000-0000-0000-000000000005', '44000000-0000-0000-0000-000000000006', now(), 'Bob custodian grant'),
  ('44100000-0000-0000-0000-000000000003', '44000000-0000-0000-0000-000000000003', 'rewards_custodian', 'global', null, 'active', '44000000-0000-0000-0000-000000000005', '44000000-0000-0000-0000-000000000006', now(), 'Carol custodian grant'),
  ('44100000-0000-0000-0000-000000000004', '44000000-0000-0000-0000-000000000004', 'mentor', 'cohort', '22000000-0000-0000-0000-000000000001', 'active', '44000000-0000-0000-0000-000000000005', '44000000-0000-0000-0000-000000000006', now(), 'David mentor grant'),
  ('44100000-0000-0000-0000-000000000005', '44000000-0000-0000-0000-000000000005', 'finance_lead', 'global', null, 'active', '44000000-0000-0000-0000-000000000004', '44000000-0000-0000-0000-000000000006', now(), 'Eve finance grant'),
  ('44100000-0000-0000-0000-000000000006', '44000000-0000-0000-0000-000000000006', 'governance', 'global', null, 'active', '44000000-0000-0000-0000-000000000004', '44000000-0000-0000-0000-000000000005', now(), 'Frank governance grant')
on conflict (id) do nothing;

create temp table pr7_inventory_baseline as
select (select count(*) from public.stock_movements) as movements,
       (select count(*) from public.vc_transactions) as vc_transactions;
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000001',null,0,'save','{"description":"Speaker budget","category":"speakers","currency":"INR","amount":"100.00"}')$$,'42501',null,'Mentor cannot draft');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';
select lives_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000001',null,0,'save','{"description":"Speaker budget","category":"speakers","currency":"INR","amount":"100.00"}')$$,'Save a budget draft');
select throws_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000001',null,0,'submit','{"description":"Speaker budget","category":"speakers","currency":"INR","amount":"100.00"}')$$,'P7001',null,'Repeat cannot submit stale draft');
select throws_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001',0,'save','{"vendor":"Fixture vendor","basis":{"currency":"INR","amount":"100.00","revision":0},"items":[{"description":"Venue","quantity":3,"unitPrice":"0.10"},{"description":"Speaker","quantity":1,"unitPrice":"99.71"}]}')$$,'P7001',null,'Stale budget basis fails');
select throws_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001',0,'submit','{"vendor":"Fixture vendor","basis":{"currency":"INR","amount":"100.00","revision":1},"items":[{"description":"Venue","quantity":3,"unitPrice":"0.101"},{"description":"Speaker","quantity":1,"unitPrice":"99.71"}]}')$$,'22023',null,'Reject excess precision');
select lives_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001',0,'submit','{"vendor":"Fixture vendor","basis":{"currency":"INR","amount":"100.00","revision":1},"items":[{"description":"Venue","quantity":3,"unitPrice":"0.10"},{"description":"Speaker","quantity":1,"unitPrice":"99.71"}]}')$$,'Submit itemized quote');
select is((select total_amount from public.quotes where id='71000000-0000-4000-8000-000000000002'),100.01::numeric,'Exact decimal totals');
select is((select (payload->>'over_proposed_budget')::boolean from public.approval_requests where subject_id='71000000-0000-4000-8000-000000000002'),true,'Quote above proposed amount is flagged');
select throws_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001',1,'apply','{}')$$,'P7002',null,'Pending review cannot be applied');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000002'),1,'changes_requested','Fixture review')$$,'Independent finance requests changes');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';
select throws_ok($$ select public.revise_approval_request(
  (select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000002'),
  'Attempt generic quote revision') $$,'42501','Revise this linked request in Procurement',
  'A linked quote cannot be revised through generic F38');
select lives_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001',1,'submit','{"vendor":"Fixture vendor","basis":{"currency":"INR","amount":"100.00","revision":1},"items":[{"description":"Venue","quantity":3,"unitPrice":"0.10"},{"description":"Speaker","quantity":1,"unitPrice":"99.70"}]}')$$,'Revise and resubmit exact quote');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';
select lives_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000001',null,1,'submit','{"description":"Speaker budget","category":"speakers","currency":"INR","amount":"100.00"}')$$,'Submit independent budget review');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';
select throws_ok($$select public.decide_approval_request((select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000002'),1,'approved','Fixture review')$$,'P0001',null,'Old reviewed version fails');
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000002'),2,'approved','Fixture review')$$,'Approve current version');
select lives_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001',2,'apply','{}')$$,'Unchanged parent submission preserves the pending quote review');
select lives_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001',2,'apply','{}')$$,'Application retry is safe');
select is((select status::text from public.quotes where id='71000000-0000-4000-8000-000000000002'),'approved','Quote is approved');
select throws_ok($$update public.quotes set total_amount=0 where id='71000000-0000-4000-8000-000000000002'$$,'42501','Use procurement commands','Direct amount edit denied');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select approval_request_id from public.budget_lines where id='71000000-0000-4000-8000-000000000001'),1,'approved','Fixture review')$$,'Finance approves the budget');
select lives_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000001',null,2,'apply','{}')$$,'Record exact approved budget');
reset role;
select is((select count(*) from public.expenditures where budget_line_id='71000000-0000-4000-8000-000000000001'),0::bigint,'No expenditure created');
select is((select count(*) from private.procurement_review_snapshots where request_id=(select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000002')),2::bigint,'Both review snapshots survive');
-- A linked but unrelated decision cannot be consumed even if its kind is correct.
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';
select lives_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000003',null,0,'save',
  '{"description":"Another budget","category":"events","currency":"INR","amount":"100.00"}')$$,'Create separate in-scope budget');
reset role;
update public.budget_lines set approval_request_id=(select approval_request_id from public.budget_lines where id='71000000-0000-4000-8000-000000000001')
  where id='71000000-0000-4000-8000-000000000003';
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';
select throws_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000003',null,1,'apply','{}')$$,
  'P7002',null,'Same-kind approval for a different budget is denied');
select is((select status::text from public.budget_lines where id='71000000-0000-4000-8000-000000000003'),'proposed','Mismatched approval leaves source unchanged');
reset role;
select is((select count(*) from public.stock_movements),
  (select movements from pr7_inventory_baseline),'Finance approval produces no inventory movement');
select is((select count(*) from public.vc_transactions),
  (select vc_transactions from pr7_inventory_baseline),'Finance approval posts no VC transaction');
insert into public.role_grants(user_id,role,scope_type,scope_id,status,requested_by,decided_by,decided_at,reason)
values ('44000000-0000-0000-0000-000000000004','finance_lead','cohort','22000000-0000-0000-0000-000000000001','active',
  '44000000-0000-0000-0000-000000000005','44000000-0000-0000-0000-000000000006',now(),'Scoped finance fixture');
select ok(not has_function_privilege('authenticated','private.save_procurement_proposal(text,uuid,uuid,integer,text,jsonb)','execute'),
  'Callers cannot skip the scoped public command');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002',
  '71000000-0000-4000-8000-000000000001',2,'apply','{}')$$,
  'P7001','Proposal unavailable or changed','Foreign programme budget is unavailable through a quote');
select throws_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000002',
  '71000000-0000-4000-8000-000000000009',2,'apply','{}')$$,
  'P7001','Proposal unavailable or changed','Missing parent returns the same result');
select throws_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000001',
  null,2,'apply','{}')$$,'P7001','Proposal unavailable or changed','Foreign programme budget cannot be queried through Apply');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';

select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000004',null,0,'save',
  '{"description":"Renewal fixture","category":"events","currency":"INR","amount":"100.00"}');
select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000005','71000000-0000-4000-8000-000000000004',0,'submit',
  '{"vendor":"Renewal vendor","basis":{"currency":"INR","amount":"100.00","revision":1},"items":[{"description":"Venue","quantity":1,"unitPrice":"50.00"}]}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';

select public.decide_approval_request((select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000005'),1,'approved','Original quote signoff');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';

select lives_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000004',null,1,'submit',
  '{"description":"Changed venue terms","category":"events","currency":"INR","amount":"120.00"}')$$,'Material parent change succeeds');
select throws_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000005','71000000-0000-4000-8000-000000000004',1,'apply','{}')$$,
  'P7002',null,'Old decision cannot approve materially changed terms');
select is_empty($$select * from public.get_procurement_current_reviews('71000000-0000-4000-8000-000000000004',
  array[(select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000005')])$$,'Workspace can show fresh review required');
select lives_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000005','71000000-0000-4000-8000-000000000004',1,'submit',
  '{"vendor":"Renewal vendor","basis":{"currency":"INR","amount":"120.00","revision":2},"items":[{"description":"Venue","quantity":1,"unitPrice":"50.00"}]}')$$,
  'Request fresh approval on the same quote');
select is((select count(*) from public.approval_requests where subject_id='71000000-0000-4000-8000-000000000005'),2::bigint,
  'Renewal preserves original decision alongside the new request');
select is((select count(*) from public.get_procurement_current_reviews('71000000-0000-4000-8000-000000000004',
  array[(select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000005')])),1::bigint,'Latest snapshot is current');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';

select public.decide_approval_request((select approval_request_id from public.quotes where id='71000000-0000-4000-8000-000000000005'),1,'approved','Renewed quote signoff');
select lives_ok($$select public.save_procurement_proposal('quote','71000000-0000-4000-8000-000000000005','71000000-0000-4000-8000-000000000004',2,'apply','{}')$$,'Apply fresh approval to same quote');
select public.decide_approval_request((select approval_request_id from public.budget_lines where id='71000000-0000-4000-8000-000000000004'),1,'changes_requested','Budget needs an update');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000006","role":"authenticated"}';

select throws_ok($$ select public.revise_approval_request(
  (select approval_request_id from public.budget_lines where id='71000000-0000-4000-8000-000000000004'),
  'Attempt generic budget revision') $$,'42501','Revise this linked request in Procurement',
  'A linked budget cannot be revised through generic F38');
select lives_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000004',null,2,'submit',
  '{"description":"Changed venue terms","category":"events","currency":"INR","amount":"120.00"}')$$,'Procurement resubmits a budget with its new snapshot');
set local role authenticated;
set local request.jwt.claims to '{"sub":"44000000-0000-0000-0000-000000000005","role":"authenticated"}';

select lives_ok($$select public.decide_approval_request((select approval_request_id from public.budget_lines where id='71000000-0000-4000-8000-000000000004'),2,'approved','Updated budget signoff')$$,'Independent reviewer approves revised budget');
select lives_ok($$select public.save_procurement_proposal('budget','71000000-0000-4000-8000-000000000004',null,3,'apply','{}')$$,'Apply the revised budget approval');
reset role;
select ok(not has_function_privilege('authenticated','private.revise_approval_request(uuid,text,text,jsonb,text)','execute'),
  'Authenticated callers cannot bypass the linked review wrapper');
select * from finish();
rollback;
