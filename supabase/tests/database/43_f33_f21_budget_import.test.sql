begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Fixtures:
--   ...0001: finance_lead (cohort F33BG) - requester & executor
--   ...0002: governance (global) - independent approver
--   ...0003: curriculum_lead (cohort F33BG) - must NOT stage/approve/execute budget imports
--   ...0004: ordinary student - must NOT stage budget imports
insert into auth.users(id, email) values
  ('41000000-0000-0000-0000-000000000001', 'f33-budget-fin@example.test'),
  ('41000000-0000-0000-0000-000000000002', 'f33-budget-gov@example.test'),
  ('41000000-0000-0000-0000-000000000003', 'f33-budget-cur@example.test'),
  ('41000000-0000-0000-0000-000000000004', 'f33-budget-stu@example.test');

insert into public.cohorts(id, code, name, intake_number, eligible_academic_years) values
  ('41100000-0000-0000-0000-000000000001', 'F33BG', 'F33 Budget Import Cohort', 991, array[1]::smallint[]),
  ('41100000-0000-0000-0000-000000000002', 'F33OT', 'F33 Other Cohort', 992, array[1]::smallint[]);

insert into public.role_grants(user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
  ('41000000-0000-0000-0000-000000000001', 'finance_lead', 'cohort', '41100000-0000-0000-0000-000000000001', 'F33 budget test', '41000000-0000-0000-0000-000000000004', 'active', '41000000-0000-0000-0000-000000000002', now()),
  ('41000000-0000-0000-0000-000000000002', 'governance', 'global', null, 'F33 budget test', '41000000-0000-0000-0000-000000000004', 'active', '41000000-0000-0000-0000-000000000001', now()),
  ('41000000-0000-0000-0000-000000000003', 'curriculum_lead', 'cohort', '41100000-0000-0000-0000-000000000001', 'F33 budget test', '41000000-0000-0000-0000-000000000004', 'active', '41000000-0000-0000-0000-000000000002', now());

-- Pre-seed an approved budget line in the OTHER cohort to test cross-cohort isolation
insert into public.budget_lines(id, cohort_id, category, description, currency, proposed_amount, created_by, proposal_revision, status)
values ('41200000-0000-0000-0000-000000000099', '41100000-0000-0000-0000-000000000002', 'events', 'Other cohort line', 'INR', 1000.00, '41000000-0000-0000-0000-000000000002', 1, 'proposed');

-- Capture baseline side-effect table counts
select set_config('test.quotes_before', (select count(*)::text from public.quotes), true);
select set_config('test.exp_before', (select count(*)::text from public.expenditures), true);
select set_config('test.vc_holds_before', (select count(*)::text from public.vc_holds), true);
select set_config('test.vc_tx_before', (select count(*)::text from public.vc_transactions), true);

-- 1. Unauthorized actors cannot stage budget imports
set local role authenticated;
set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok(
  $$select public.stage_programme_import('41100000-0000-0000-0000-000000000001','budget','unauth',repeat('a',64),'[{"source_key":"F33BG:SPK-01","action":"create","payload":{"line_key":"SPK-01","category":"speakers","description":"Nope","currency":"INR","proposed_amount":"100.00"}}]','{}')$$,
  '42501', null, 'ordinary student cannot stage budget import'
);

set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.stage_programme_import('41100000-0000-0000-0000-000000000001','budget','cur-denied',repeat('a',64),'[{"source_key":"F33BG:SPK-01","action":"create","payload":{"line_key":"SPK-01","category":"speakers","description":"Nope","currency":"INR","proposed_amount":"100.00"}}]','{}')$$,
  '42501', null, 'curriculum_lead cannot stage budget import'
);

-- 2. Validation edge cases in stage_programme_import
set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok(
  $$select public.stage_programme_import('41100000-0000-0000-0000-000000000001','budget','bad-col',repeat('a',64),'[{"source_key":"F33BG:SPK-01","action":"create","payload":{"line_key":"SPK-01","category":"speakers","description":"Bad","currency":"INR","proposed_amount":"100.00","approved_amount":"100.00"}}]','{}')$$,
  '22023', null, 'unknown approved_amount column rejected on staging'
);
select throws_ok(
  $$select public.stage_programme_import('41100000-0000-0000-0000-000000000001','budget','bad-money',repeat('a',64),'[{"source_key":"F33BG:SPK-01","action":"create","payload":{"line_key":"SPK-01","category":"speakers","description":"Bad","currency":"INR","proposed_amount":100.00}}]','{}')$$,
  '22023', null, 'numeric float proposed_amount rejected (string required)'
);
select throws_ok(
  $$select public.stage_programme_import('41100000-0000-0000-0000-000000000001','budget','bad-key',repeat('a',64),'[{"source_key":"WRONG:SPK-01","action":"create","payload":{"line_key":"SPK-01","category":"speakers","description":"Bad","currency":"INR","proposed_amount":"100.00"}}]','{}')$$,
  '22023', null, 'mismatched cohort prefix in source_key rejected'
);
select throws_ok(
  $$select public.stage_programme_import('41100000-0000-0000-0000-000000000001','budget','cross-cohort',repeat('a',64),'[{"source_key":"F33BG:XCOH","action":"update","payload":{"line_key":"XCOH","category":"events","description":"Cross","currency":"INR","proposed_amount":"100.00","budget_id":"41200000-0000-0000-0000-000000000099"}}]','{}')$$,
  '22023', null, 'cross-cohort budget_id rejected on staging'
);
select throws_ok(
  $$select public.stage_programme_import('41100000-0000-0000-0000-000000000001','budget','dup-key',repeat('a',64),'[{"source_key":"F33BG:DUP1","action":"create","payload":{"line_key":"DUP1","category":"speakers","description":"One","currency":"INR","proposed_amount":"100.00"}},{"source_key":"F33BG:DUP1","action":"create","payload":{"line_key":"dup1","category":"speakers","description":"Two","currency":"INR","proposed_amount":"200.00"}}]','{}')$$,
  '22023', null, 'duplicate line_key within batch rejected case-insensitively'
);

-- 3. Valid staging, separation of duties, and independent approval
select set_config(
  'test.b_job1',
  public.stage_programme_import(
    '41100000-0000-0000-0000-000000000001',
    'budget',
    'budget_batch_1.csv',
    repeat('1', 64),
    '[{"source_key":"F33BG:SPK-01","action":"create","payload":{"line_key":"spk-01","category":"speakers","description":"Opening keynote estimate","currency":"inr","proposed_amount":"25000.00","planned_quantity":1,"notes":"Synthetic draft"}},{"source_key":"F33BG:MERCH-01","action":"create","payload":{"line_key":"MERCH-01","category":"merchandise","description":"T-shirt planning batch","currency":"INR","proposed_amount":"45000.50","planned_quantity":100}}]',
    '{}'
  )::text,
  true
);
select is(
  (select status::text from public.import_jobs where id = current_setting('test.b_job1')::uuid),
  'validated',
  'budget import stages to validated'
);
select throws_ok(
  $$select public.approve_import_job(current_setting('test.b_job1')::uuid)$$,
  '42501', null, 'requester cannot self-approve budget import'
);

set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.approve_import_job(current_setting('test.b_job1')::uuid)$$,
  '42501', null, 'curriculum_lead cannot approve budget import'
);

set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok(
  $$select public.approve_import_job(current_setting('test.b_job1')::uuid)$$,
  'governance independently approves budget import'
);

set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.execute_import_job(current_setting('test.b_job1')::uuid)$$,
  '42501', null, 'curriculum_lead cannot execute budget import'
);

-- 4. Execute as finance_lead -> proposed drafts only, zero spend/VC side effects
set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok(
  $$select public.execute_import_job(current_setting('test.b_job1')::uuid)$$,
  'finance_lead executes budget import cleanly'
);
select is(
  (select count(*) from public.budget_lines where cohort_id = '41100000-0000-0000-0000-000000000001' and status = 'proposed' and approved_amount is null and approval_request_id is null),
  2::bigint,
  'both imported budget lines stay strictly proposed with null approved_amount and approval_request_id'
);
select is(
  (select count(*) from public.quotes)::text,
  current_setting('test.quotes_before'),
  'budget import creates zero quotes'
);
select is(
  (select count(*) from public.expenditures)::text,
  current_setting('test.exp_before'),
  'budget import posts zero expenditures'
);
select is(
  (select count(*) from public.vc_holds)::text,
  current_setting('test.vc_holds_before'),
  'budget import creates zero vc_holds'
);
select is(
  (select count(*) from public.vc_transactions)::text,
  current_setting('test.vc_tx_before'),
  'budget import creates zero vc_transactions'
);

-- 5. Idempotent re-import skips unchanged line without creating duplicate or bumping revision
select set_config(
  'test.b_job2',
  public.stage_programme_import(
    '41100000-0000-0000-0000-000000000001',
    'budget',
    'budget_batch_2.csv',
    repeat('2', 64),
    '[{"source_key":"F33BG:SPK-01","action":"update","payload":{"line_key":"SPK-01","category":"speakers","description":"Opening keynote estimate","currency":"INR","proposed_amount":"25000.00"}}]',
    '{}'
  )::text,
  true
);
set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.approve_import_job(current_setting('test.b_job2')::uuid);
set local request.jwt.claims = '{"sub":"41000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is(
  (public.execute_import_job(current_setting('test.b_job2')::uuid)->>'skipped')::integer,
  1,
  'identical budget re-import skips idempotently'
);
select is(
  (select count(*) from public.budget_lines where cohort_id = '41100000-0000-0000-0000-000000000001'),
  2::bigint,
  're-import does not duplicate budget_lines'
);

select * from finish();
rollback;
