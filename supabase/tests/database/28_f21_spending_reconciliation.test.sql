begin;
create extension if not exists pgtap schema extensions;
select plan(71);
insert into auth.users(id,email) values ('46000000-0000-4000-8000-000000000001','pr8-1@test.local');
insert into public.profiles(id,full_name,display_name) values ('46000000-0000-4000-8000-000000000001','Fixture 1','Fixture 1') on conflict (id) do update set full_name=excluded.full_name, display_name=excluded.display_name;
insert into auth.users(id,email) values ('46000000-0000-4000-8000-000000000002','pr8-2@test.local');
insert into public.profiles(id,full_name,display_name) values ('46000000-0000-4000-8000-000000000002','Fixture 2','Fixture 2') on conflict (id) do update set full_name=excluded.full_name, display_name=excluded.display_name;
insert into auth.users(id,email) values ('46000000-0000-4000-8000-000000000003','pr8-3@test.local');
insert into public.profiles(id,full_name,display_name) values ('46000000-0000-4000-8000-000000000003','Fixture 3','Fixture 3') on conflict (id) do update set full_name=excluded.full_name, display_name=excluded.display_name;
insert into auth.users(id,email) values ('46000000-0000-4000-8000-000000000004','pr8-4@test.local');
insert into public.profiles(id,full_name,display_name) values ('46000000-0000-4000-8000-000000000004','Fixture 4','Fixture 4') on conflict (id) do update set full_name=excluded.full_name, display_name=excluded.display_name;
insert into auth.users(id,email) values ('46000000-0000-4000-8000-000000000005','pr8-5@test.local');
insert into public.profiles(id,full_name,display_name) values ('46000000-0000-4000-8000-000000000005','Fixture 5','Fixture 5') on conflict (id) do update set full_name=excluded.full_name, display_name=excluded.display_name;
insert into public.cohorts(id,code,name,intake_number,eligible_academic_years,status) values ('73000000-0000-4000-8000-000000000090','F21-8','PR8 scope',1,array[1]::smallint[],'draft');
insert into public.role_grants(user_id,role,scope_type,scope_id,status,requested_by,decided_by,decided_at,reason) values ('46000000-0000-4000-8000-000000000001','finance_lead','global',null,'active','46000000-0000-4000-8000-000000000003','46000000-0000-4000-8000-000000000004',now(),'PR8 fixture');
insert into public.role_grants(user_id,role,scope_type,scope_id,status,requested_by,decided_by,decided_at,reason) values ('46000000-0000-4000-8000-000000000002','finance_lead','global',null,'active','46000000-0000-4000-8000-000000000003','46000000-0000-4000-8000-000000000004',now(),'PR8 fixture');
insert into public.role_grants(user_id,role,scope_type,scope_id,status,requested_by,decided_by,decided_at,reason) values ('46000000-0000-4000-8000-000000000003','governance','global',null,'active','46000000-0000-4000-8000-000000000003','46000000-0000-4000-8000-000000000004',now(),'PR8 fixture');
insert into public.role_grants(user_id,role,scope_type,scope_id,status,requested_by,decided_by,decided_at,reason) values ('46000000-0000-4000-8000-000000000004','mentor','global',null,'active','46000000-0000-4000-8000-000000000003','46000000-0000-4000-8000-000000000002',now(),'PR8 fixture');
insert into public.role_grants(user_id,role,scope_type,scope_id,status,requested_by,decided_by,decided_at,reason) values ('46000000-0000-4000-8000-000000000005','finance_lead','cohort','73000000-0000-4000-8000-000000000090','active','46000000-0000-4000-8000-000000000003','46000000-0000-4000-8000-000000000004',now(),'PR8 fixture');
create temp table spending_baseline as select
 (select count(*) from public.stock_movements) as stock,
 (select count(*) from public.vc_transactions) as vc;
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_procurement_proposal('budget','73000000-0000-4000-8000-000000000001',null,0,'save','{"description": "Test budget", "category": "events", "currency": "INR", "amount": "100.00"}');
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000002','73000000-0000-4000-8000-000000000001',0,'submit','{"vendor": "Venue A", "basis": {"currency": "INR", "amount": "100.00", "revision": 1}, "items": [{"description": "Line", "quantity": 1, "unitPrice": "80.00"}]}');
select public.save_procurement_proposal('budget','73000000-0000-4000-8000-000000000001',null,1,'submit','{"description": "Test budget", "category": "events", "currency": "INR", "amount": "100.00"}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000001' and kind='budget'),1,'approved','Test decision')$$,'Independent budget approval');
select public.save_procurement_proposal('budget','73000000-0000-4000-8000-000000000001',null,2,'apply','{}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';

set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000002' and kind='quote'),1,'approved','Test decision')$$,'Independent quote approval 2');
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000002','73000000-0000-4000-8000-000000000001',1,'apply','{}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000003','73000000-0000-4000-8000-000000000001',0,'submit','{"vendor": "Vendor", "basis": {"currency": "INR", "amount": "100.00", "revision": 2}, "items": [{"description": "Line", "quantity": 1, "unitPrice": "40.00"}]}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000003' and kind='quote'),1,'approved','Test decision')$$,'Independent quote approval 3');
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000003','73000000-0000-4000-8000-000000000001',1,'apply','{}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000004','73000000-0000-4000-8000-000000000001',0,'submit','{"vendor": "Vendor", "basis": {"currency": "INR", "amount": "100.00", "revision": 2}, "items": [{"description": "Line", "quantity": 1, "unitPrice": "70.00"}]}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000004' and kind='quote'),1,'approved','Test decision')$$,'Independent quote approval 4');
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000004','73000000-0000-4000-8000-000000000001',1,'apply','{}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000005','73000000-0000-4000-8000-000000000001',0,'submit','{"vendor": "Vendor", "basis": {"currency": "INR", "amount": "100.00", "revision": 2}, "items": [{"description": "Line", "quantity": 1, "unitPrice": "25.00"}]}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000005' and kind='quote'),1,'approved','Test decision')$$,'Independent quote approval 5');
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000005','73000000-0000-4000-8000-000000000001',1,'apply','{}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000006','73000000-0000-4000-8000-000000000001',0,'submit','{"vendor": "Vendor", "basis": {"currency": "INR", "amount": "100.00", "revision": 2}, "items": [{"description": "Line", "quantity": 1, "unitPrice": "10.00"}]}');
-- End of reusable committed fixtures for the concurrent smoke test.
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000004","role":"authenticated"}';
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','80',null)$$,'42501',null,'Mentor cannot commit');
select throws_ok($$select public.procurement_monthly_reconciliation(date_trunc('month',now() at time zone 'UTC')::date)$$,'42501',null,'Mentor cannot export');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','80',null)$$,'42501',null,'Governance read role cannot record');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000005","role":"authenticated"}';
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','80',null)$$,'P7001',null,'Scoped finance cannot commit a programme-wide budget');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000099','commitment','73000000-0000-4000-8000-000000000002','80',null)$$,'P7001',null,'Missing budget produces the same result');
select throws_ok($$select public.procurement_monthly_reconciliation(date_trunc('month',now() at time zone 'UTC')::date)$$,'42501',null,'Scoped finance cannot export programme-wide ledgers');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','10',null)$$,'P7002',null,'Submitted quote cannot commit');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','79.99',null)$$,'P7002',null,'Amount must match exact quote');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','80.001',null)$$,'22023',null,'Excess precision rejected');
select throws_ok($$insert into public.expenditures(budget_line_id,kind,amount,currency,recorded_by) values ('73000000-0000-4000-8000-000000000001','commitment',1,'INR','46000000-0000-4000-8000-000000000001')$$,'42501',null,'Direct table insert blocked');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','80.00',null)),'recorded','In-budget commitment records');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','80',null)),'recorded','Exact retry returns the original result');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','81',null)$$,'P7001',null,'Changed retry cannot overwrite');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000019','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000002','80',null)$$,'P7001',null,'Cannot commit the same quote twice');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000012','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000003','40',null)),'pending','Cumulative spend above the cap needs signoff');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000012','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000003','40',null)),'pending','Pending retry does not duplicate review');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000019','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000003','40',null)$$,'P7001',null,'New request ID cannot duplicate active review');
select is((select count(*) from public.expenditures where id='73000000-0000-4000-8000-000000000012'),0::bigint,'Pending review produces no ledger entry');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000012' and kind='commitment'),1,'approved','Test decision')$$,'42501',null,'Requester cannot approve own commitment');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000012' and kind='commitment'),1,'approved','Test decision')$$,'Second finance user approves exact commitment');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000012','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000004','40',null)$$,'P7001',null,'Cannot transfer signoff to a different quote');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000012','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000003','40',null)),'recorded','Independent exact signoff permits over-budget record');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000013','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000004','70',null)),'pending','Next over-budget quote needs its own signoff');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$select public.decide_approval_request((select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000013' and kind='commitment'),1,'declined','Test decision')$$,'Decline separate commitment');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000013','73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000004','70',null)$$,'P7002',null,'Declined request cannot be applied');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000001','actual','73000000-0000-4000-8000-000000000011','40','   ')$$,'22023',null,'Blank invoice rejected');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000001','actual','73000000-0000-4000-8000-000000000011','0','Invoice 1')$$,'22023',null,'Zero amount rejected');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000001','actual','73000000-0000-4000-8000-000000000003','40','Invoice 1')$$,'P7001',null,'Invoice requires a commitment, not a quote');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000001','actual','73000000-0000-4000-8000-000000000011','42.50',' Invoice 1 ')),'recorded','Actual spend linked to the commitment');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000021','73000000-0000-4000-8000-000000000001','actual','73000000-0000-4000-8000-000000000011','42.50','Invoice 1')),'recorded','Normalized invoice retry is idempotent');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000022','73000000-0000-4000-8000-000000000001','actual','73000000-0000-4000-8000-000000000011','42.50','invoice 1')$$,'P7001',null,'Different request cannot duplicate invoice reference');
select is((select public.record_procurement_spending('73000000-0000-4000-8000-000000000023','73000000-0000-4000-8000-000000000001','actual','73000000-0000-4000-8000-000000000011','12','Invoice 2')),'recorded','Second distinct invoice remains separate');
select is((select sum(amount) from public.expenditures where budget_line_id='73000000-0000-4000-8000-000000000001' and kind='actual'),54.50::numeric,'Actuals remain independent of committed amount');
select is((select sum(amount) from public.expenditures where budget_line_id='73000000-0000-4000-8000-000000000001' and kind='commitment'),120::numeric,'Committed amount unchanged by invoices');
select is((select total from public.procurement_monthly_reconciliation(date_trunc('month',now() at time zone 'UTC')::date) where section='Funding' and metric='actual' and unit='INR'),'54.50','Monthly funding groups actual by currency');
select is((select total from public.procurement_monthly_reconciliation(date_trunc('month',now() at time zone 'UTC')::date) where metric='Commitments missing an invoice at cutoff'),'1','Unresolved commitment remains visible');
select throws_ok($$select public.procurement_monthly_reconciliation('2026-11-02')$$,'22023',null,'Non-month boundary is rejected');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000003","role":"authenticated"}';
select is((select count(*) from public.procurement_monthly_reconciliation(date_trunc('month',now() at time zone 'UTC')::date) where section='VC'),5::bigint,'Global governance can read aggregate VC metrics');
reset role;
select throws_ok($$update public.expenditures set amount=1 where id='73000000-0000-4000-8000-000000000021'$$,'P0001',null,'Even privileged callers cannot rewrite invoice history');
select is((select count(*) from public.stock_movements),(select stock from spending_baseline),'Spending did not move stock');
select is((select count(*) from public.vc_transactions),(select vc from spending_baseline),'Spending did not update wallets');

-- Linked commitments must request fresh signoff through Procurement.
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.record_procurement_spending('73000000-0000-4000-8000-000000000014',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000005','25',null),
  'pending','Another quote requires separate signoff');
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok($$ select public.decide_approval_request(
  (select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000014'),
  1,'changes_requested','Review needs revisions') $$, 'Reviewer requests changes');
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$ select public.revise_approval_request(
  (select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000014'),
  'Revised commitment',null,'{"amount":1}','Changed snapshot') $$,
  '42501','Request fresh commitment review in Procurement','Linked commitment cannot be revised through generic F38');
select is(public.record_procurement_spending('73000000-0000-4000-8000-000000000015',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000005','25',null),
  'pending','Procurement can submit fresh signoff on the same quote');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.decide_approval_request(
  (select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000015'),
  1,'approved','Independent signoff on previous quote');
reset role;
-- Simulate an approved quote left stale by a previously inconsistent version.
update public.quotes set proposal_revision=2 where id='73000000-0000-4000-8000-000000000005';
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$select public.save_procurement_proposal(
  'quote','73000000-0000-4000-8000-000000000005','73000000-0000-4000-8000-000000000001',2,'submit',
  '{"vendor":"Vendor","basis":{"currency":"INR","amount":"100.00","revision":2},"items":[{"description":"Line","quantity":1,"unitPrice":"25.00"}]}')$$,
  'Procurement renews an approved but stale quote');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.decide_approval_request((select approval_request_id from public.quotes
  where id='73000000-0000-4000-8000-000000000005'),1,'approved','Renewed quote signoff');
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000005',
  '73000000-0000-4000-8000-000000000001',3,'apply','{}');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$ select public.record_procurement_spending('73000000-0000-4000-8000-000000000015',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000005','25',null) $$,
  'P7002',null,'Earlier approved commitment cannot authorize the renewed quote');
select is(public.record_procurement_spending('73000000-0000-4000-8000-000000000016',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000005','25',null),
  'pending','An older approved commitment does not block fresh signoff for a renewed quote');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.decide_approval_request(
  (select id from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000016'),
  1,'approved','Independent spending signoff for renewed quote');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.record_procurement_spending('73000000-0000-4000-8000-000000000016',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000005','25',null),
  'recorded','Exact fresh spending signoff permits the renewed quote commitment');
select is((select count(*) from public.expenditures where kind='commitment' and quote_id='73000000-0000-4000-8000-000000000005'),
  1::bigint,'The old signoff and retries produce no duplicate commitment');
reset role;

-- Invoice evidence is read through invoker RLS, even when callers know the IDs.
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select results_eq(
  $$ select * from public.procurement_linked_invoices('73000000-0000-4000-8000-000000000001',
    array['73000000-0000-4000-8000-000000000011','73000000-0000-4000-8000-000000000012']::uuid[]) $$,
  $$ values ('73000000-0000-4000-8000-000000000011'::uuid) $$,
  'Only the commitment with invoice evidence is returned'
);
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000005","role":"authenticated"}';
select is_empty(
  $$ select * from public.procurement_linked_invoices('73000000-0000-4000-8000-000000000001',
    array['73000000-0000-4000-8000-000000000011']::uuid[]) $$,
  'Cohort finance cannot infer programme-wide invoices'
);
reset role;
select ok(not has_function_privilege('anon','public.procurement_monthly_reconciliation(date)','execute'),
  'Anonymous callers cannot invoke financial exports');
select ok(not has_function_privilege('anon','public.record_procurement_spending(uuid,uuid,public.expenditure_kind,uuid,text,text)','execute'),
  'Anonymous callers cannot invoke write commands');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select results_eq(
  $$ select payload->>'category', payload->>'vendor', payload->>'currency', (payload->>'amount')::numeric
     from public.approval_requests where subject_id='73000000-0000-4000-8000-000000000012' and kind='commitment' $$,
  $$ values ('events'::text, 'Vendor'::text, 'INR'::text, 40.00::numeric) $$,
  'Independent finance reviewer sees the approved category, vendor, currency and commitment amount'
);
reset role;
-- The approver and later recorder are separate from the original requester.
insert into public.role_grants(user_id,role,scope_type,status,requested_by,decided_by,decided_at,reason)
values ('46000000-0000-4000-8000-000000000004','finance_lead','global','active',
 '46000000-0000-4000-8000-000000000003','46000000-0000-4000-8000-000000000002',now(),'Finance handoff fixture');
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.decide_approval_request((select approval_request_id from public.quotes
  where id='73000000-0000-4000-8000-000000000006'),1,'approved','Approve handoff quote');
select public.save_procurement_proposal('quote','73000000-0000-4000-8000-000000000006',
  '73000000-0000-4000-8000-000000000001',1,'apply','{}');
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.record_procurement_spending('73000000-0000-4000-8000-000000000031',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','10',null),
  'pending','Original finance lead requests over-budget signoff');
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000004","role":"authenticated"}';
select is((select count(*) from public.commitment_requests where id='73000000-0000-4000-8000-000000000031'),
  0::bigint,'Another finance lead cannot see pending requests in the spending workspace');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000031',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','10',null)$$,
  'P7002',null,'Another finance lead cannot record without independent signoff');
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.decide_approval_request((select id from public.approval_requests
  where subject_id='73000000-0000-4000-8000-000000000031'),1,'approved','Independent commitment signoff');
reset role;
update public.role_grants set status='revoked', revoked_at=now(),
  revoked_by='46000000-0000-4000-8000-000000000003',revoke_reason='Finance handoff'
where user_id='46000000-0000-4000-8000-000000000001' and role='finance_lead';
set local role authenticated;
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000031',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','10',null)$$,
  '42501',null,'Revoked requester cannot record');
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000005","role":"authenticated"}';
select is((select count(*) from public.commitment_requests where id='73000000-0000-4000-8000-000000000031'),
  0::bigint,'Finance outside the budget scope cannot see approved handoffs');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000031',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','10',null)$$,
  'P7001',null,'Finance outside the budget scope cannot record approved handoffs');
set local request.jwt.claims to '{"sub":"46000000-0000-4000-8000-000000000004","role":"authenticated"}';
select is((select count(*) from public.commitment_requests where id='73000000-0000-4000-8000-000000000031'),
  1::bigint,'An in-scope finance lead can find the approved handoff');
select throws_ok($$select public.record_procurement_spending('73000000-0000-4000-8000-000000000031',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','11',null)$$,
  'P7001',null,'Recorder cannot change the approved amount');
select is(public.record_procurement_spending('73000000-0000-4000-8000-000000000031',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','10',null),
  'recorded','In-scope finance lead records the exact approved commitment');
select is(public.record_procurement_spending('73000000-0000-4000-8000-000000000031',
  '73000000-0000-4000-8000-000000000001','commitment','73000000-0000-4000-8000-000000000006','10',null),
  'recorded','Exact recorder retry preserves the recorded result');
reset role;
select results_eq(
  $$ select a.metadata->>'requested_by',a.metadata->>'approved_by',a.actor_id,e.recorded_by
    from public.audit_events a join public.expenditures e on e.id=a.entity_id
    where a.action='procurement.spending.recorded' and e.id='73000000-0000-4000-8000-000000000031' $$,
  $$ values ('46000000-0000-4000-8000-000000000001'::text,'46000000-0000-4000-8000-000000000002'::text,
    '46000000-0000-4000-8000-000000000004'::uuid,'46000000-0000-4000-8000-000000000004'::uuid) $$,
  'Audit preserves the requester, independent approver and actual recorder once');
select * from finish();
rollback;
