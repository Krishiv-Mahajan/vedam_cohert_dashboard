-- 08_f33_import_pipeline.test.sql
-- pgTAP tests for F33 Import and Reconcile Pipeline hardening.

begin;
create extension if not exists pgtap;

select plan(28);

-- Setup test actors
-- a1: Governance Officer 1 (Requester)
-- a2: Governance Officer 2 (Approver)
-- a3: Curriculum Lead
-- b1: Student (Unauthorized)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@vedam.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@vedam.org'),
  ('00000000-0000-0000-0000-0000000000a3', 'curr1@vedam.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'stu1@vedam.org');

-- Setup test cohort
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, planned_days, planned_sessions)
values ('20000000-0000-0000-0000-000000000099', 'C99', 'Import Test Cohort', 99, array[1]::smallint[], 180, 26);

-- Setup role grants
insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'curriculum_lead', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-0000000000a1', 'rewards_custodian', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'rewards_custodian', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now());

-- Setup test merchandise & variant for inventory_plan tests
insert into public.reward_items (id, name, kind, status) values
  ('41000000-0000-0000-0000-000000000099', 'Cohort Gift Backpack', 'merchandise', 'draft');

insert into public.reward_variants (id, item_id, sku, label, status) values
  ('42000000-0000-0000-0000-000000000099', '41000000-0000-0000-0000-000000000099', 'BAG-PRO-99', 'Pro Edition', 'draft');

-- ---------------------------------------------------------------------------
-- Test 1: Unauthenticated user cannot create import job
-- ---------------------------------------------------------------------------
set local role anon;

select throws_ok(
  $$ insert into public.import_jobs (import_type, source_reference, cohort_id, requested_by)
     values ('cohort_days', 'workbook_tab_days', '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1') $$,
  '42501', null,
  'Test 1: Unauthenticated user cannot create import jobs'
);

-- ---------------------------------------------------------------------------
-- Test 2: Unauthorized student cannot create import job
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_ok(
  $$ insert into public.import_jobs (import_type, source_reference, cohort_id, requested_by)
     values ('cohort_days', 'workbook_tab_days', '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000b1') $$,
  '42501', null,
  'Test 2: Unauthorized student cannot create import jobs'
);

-- ---------------------------------------------------------------------------
-- Test 3: Authorized Governance officer creates draft import job
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.import_jobs (id, import_type, source_reference, cohort_id, requested_by, status, preview)
     values ('90000000-0000-0000-0000-000000000001', 'cohort_days', 'curriculum_v1.xlsx',
             '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', 'draft', '{"rows_count": 2}'::jsonb) $$,
  'Test 3: Authorized governance officer creates draft import job'
);

-- ---------------------------------------------------------------------------
-- Test 4: Importer stages rows into import_job_rows
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.import_job_rows (job_id, row_number, action, payload)
     values ('90000000-0000-0000-0000-000000000001', 1, 'create', '{"day_number": 1, "title": "Day 1 Orientation", "planned_minutes": 120, "notes": "Welcome"}'::jsonb),
            ('90000000-0000-0000-0000-000000000001', 2, 'create', '{"day_number": 2, "title": "Day 2 Tooling", "planned_minutes": 180, "notes": "Git setup"}'::jsonb) $$,
  'Test 4: Importer inserts parsed rows into import_job_rows'
);

-- ---------------------------------------------------------------------------
-- Test 5: Importer updates job status to validated
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ update public.import_jobs
     set status = 'validated', preview = '{"valid": 2, "conflicts": 0}'::jsonb
     where id = '90000000-0000-0000-0000-000000000001' $$,
  'Test 5: Importer updates job to validated with preview summary'
);

-- ---------------------------------------------------------------------------
-- Test 6: Requester CANNOT approve their own import job (Separation of Duties)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.approve_import_job('90000000-0000-0000-0000-000000000001') $$,
  '42501', null,
  'Test 6: Requester cannot approve their own import job (separation of duties)'
);

-- ---------------------------------------------------------------------------
-- Test 7: Unapproved job cannot be executed
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.execute_import_job('90000000-0000-0000-0000-000000000001') $$,
  'P0001',
  'Import job 90000000-0000-0000-0000-000000000001 must be approved before execution (current status: validated)',
  'Test 7: Unapproved job cannot be executed'
);

-- ---------------------------------------------------------------------------
-- Test 8: Another Governance officer approves the import job
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select lives_ok(
  $$ select public.approve_import_job('90000000-0000-0000-0000-000000000001') $$,
  'Test 8: Second governance officer approves the import job'
);

-- Verify status is approved
select is(
  (select status from public.import_jobs where id = '90000000-0000-0000-0000-000000000001'),
  'approved'::public.import_status,
  'Test 9: Job status is approved'
);

-- ---------------------------------------------------------------------------
-- Test 10: Execute approved import job applies rows into cohort_days
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.execute_import_job('90000000-0000-0000-0000-000000000001') $$,
  'Test 10: execute_import_job executes successfully'
);

-- Verify job status is completed
select is(
  (select status from public.import_jobs where id = '90000000-0000-0000-0000-000000000001'),
  'completed'::public.import_status,
  'Test 11: Job status is completed after execution'
);

-- Verify rows in cohort_days
select is(
  (select count(*)::integer from public.cohort_days where cohort_id = '20000000-0000-0000-0000-000000000099'),
  2,
  'Test 12: Exactly 2 cohort_days rows created'
);

select is(
  (select title from public.cohort_days where cohort_id = '20000000-0000-0000-0000-000000000099' and day_number = 1),
  'Day 1 Orientation',
  'Test 13: Day 1 record matches imported payload'
);

-- Verify source_import_job_id tracking
select is(
  (select source_import_job_id from public.cohort_days where cohort_id = '20000000-0000-0000-0000-000000000099' and day_number = 1),
  '90000000-0000-0000-0000-000000000001'::uuid,
  'Test 14: cohort_days tracks source_import_job_id'
);

-- ---------------------------------------------------------------------------
-- Test 15: Re-importing same day updates rather than duplicating (Idempotence)
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

insert into public.import_jobs (id, import_type, source_reference, cohort_id, requested_by, status, preview)
values ('90000000-0000-0000-0000-000000000002', 'cohort_days', 'curriculum_v2_update.xlsx',
        '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', 'draft', '{}'::jsonb);

insert into public.import_job_rows (job_id, row_number, action, payload)
values ('90000000-0000-0000-0000-000000000002', 1, 'update', '{"day_number": 1, "title": "Day 1 Updated Orientation", "planned_minutes": 150}'::jsonb);

update public.import_jobs
set status = 'validated'
where id = '90000000-0000-0000-0000-000000000002';

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select public.approve_import_job('90000000-0000-0000-0000-000000000002');
select public.execute_import_job('90000000-0000-0000-0000-000000000002');

-- Still 2 days total
select is(
  (select count(*)::integer from public.cohort_days where cohort_id = '20000000-0000-0000-0000-000000000099'),
  2,
  'Test 15: Reimporting does not duplicate days'
);

-- Day 1 updated title
select is(
  (select title from public.cohort_days where cohort_id = '20000000-0000-0000-0000-000000000099' and day_number = 1),
  'Day 1 Updated Orientation',
  'Test 16: Day 1 record successfully updated on reimport'
);

-- ---------------------------------------------------------------------------
-- Test 17: cancel_import_job cancels draft job
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

insert into public.import_jobs (id, import_type, source_reference, cohort_id, requested_by, status)
values ('90000000-0000-0000-0000-000000000003', 'cohort_days', 'to_cancel.xlsx',
        '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', 'draft');

select lives_ok(
  $$ select public.cancel_import_job('90000000-0000-0000-0000-000000000003', 'Discarded by user') $$,
  'Test 17: cancel_import_job executes on draft job'
);

select is(
  (select status from public.import_jobs where id = '90000000-0000-0000-0000-000000000003'),
  'cancelled'::public.import_status,
  'Test 18: Job status is cancelled'
);

-- ---------------------------------------------------------------------------
-- Test 19: Tamper Guard: modifying staged rows resets validated job to draft
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

insert into public.import_jobs (id, import_type, source_reference, cohort_id, requested_by, status)
values ('90000000-0000-0000-0000-000000000004', 'cohort_days', 'tamper_test.xlsx',
        '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', 'draft');

insert into public.import_job_rows (job_id, row_number, action, payload)
values ('90000000-0000-0000-0000-000000000004', 1, 'create', '{"day_number": 10, "title": "Day 10"}'::jsonb);

update public.import_jobs set status = 'validated' where id = '90000000-0000-0000-0000-000000000004';

-- Tamper: insert additional row while validated
insert into public.import_job_rows (job_id, row_number, action, payload)
values ('90000000-0000-0000-0000-000000000004', 2, 'create', '{"day_number": 11, "title": "Day 11 Tampered"}'::jsonb);

select is(
  (select status from public.import_jobs where id = '90000000-0000-0000-0000-000000000004'),
  'draft'::public.import_status,
  'Test 19: Staged row mutation automatically reverts validated job to draft'
);

-- ---------------------------------------------------------------------------
-- Test 20: Tamper Guard: approved job staged rows cannot be modified (42501)
-- ---------------------------------------------------------------------------
update public.import_jobs set status = 'validated' where id = '90000000-0000-0000-0000-000000000004';
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select public.approve_import_job('90000000-0000-0000-0000-000000000004');

select throws_ok(
  $$ insert into public.import_job_rows (job_id, row_number, action, payload)
     values ('90000000-0000-0000-0000-000000000004', 3, 'create', '{"day_number": 12, "title": "Post-Approval Tamper"}'::jsonb) $$,
  '42501', null,
  'Test 20: Cannot insert rows into approved import job (tamper guard)'
);

-- ---------------------------------------------------------------------------
-- Test 21: Tamper Guard: cannot approve job with unresolved conflicts (42501)
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

insert into public.import_jobs (id, import_type, source_reference, cohort_id, requested_by, status)
values ('90000000-0000-0000-0000-000000000005', 'cohort_days', 'conflict_test.xlsx',
        '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', 'draft');

insert into public.import_job_rows (job_id, row_number, action, payload, error)
values ('90000000-0000-0000-0000-000000000005', 1, 'conflict', '{"day_number": 999}'::jsonb, 'Day out of bounds');

update public.import_jobs set status = 'validated' where id = '90000000-0000-0000-0000-000000000005';

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select throws_ok(
  $$ select public.approve_import_job('90000000-0000-0000-0000-000000000005') $$,
  '42501', 'Cannot approve import job with 1 unresolved conflict(s)',
  'Test 21: Cannot approve import job with unresolved conflicts'
);

-- ---------------------------------------------------------------------------
-- Test 22: Gift / Merchandise proposal import (inventory_plan)
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

insert into public.import_jobs (id, import_type, source_reference, cohort_id, requested_by, status)
values ('90000000-0000-0000-0000-000000000006', 'inventory_plan', 'merchandise_forecast_q1.csv',
        '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', 'draft');

insert into public.import_job_rows (job_id, row_number, action, payload)
values ('90000000-0000-0000-0000-000000000006', 1, 'create',
        '{"sku": "BAG-PRO-99", "proposed_quantity": 50, "proposed_unit_cost": 25.50, "notes": "Batch 1 Forecast"}'::jsonb);

update public.import_jobs set status = 'validated' where id = '90000000-0000-0000-0000-000000000006';

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select public.approve_import_job('90000000-0000-0000-0000-000000000006');
select public.execute_import_job('90000000-0000-0000-0000-000000000006');

select is(
  (select proposed_quantity from public.inventory_plans where source_import_job_id = '90000000-0000-0000-0000-000000000006'),
  50,
  'Test 22: inventory_plans proposed quantity imported accurately'
);

-- ---------------------------------------------------------------------------
-- Test 23: INVARIANT: Gift proposals NEVER create live stock (available_qty = 0)
-- ---------------------------------------------------------------------------
select is(
  (select available_qty from public.reward_variants where sku = 'BAG-PRO-99'),
  0,
  'Test 23: INVARIANT: Proposed gift quantities add zero available live stock'
);

select is(
  (select received_qty from public.reward_variants where sku = 'BAG-PRO-99'),
  0,
  'Test 24: INVARIANT: Proposed gift quantities do not alter received_qty'
);

-- ---------------------------------------------------------------------------
-- Test 25: Resumable partial-failure execution
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

insert into public.import_jobs (id, import_type, source_reference, cohort_id, requested_by, status)
values ('90000000-0000-0000-0000-000000000007', 'cohort_days', 'partial_failure_test.xlsx',
        '20000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000a1', 'draft');

-- Row 1: Valid Day 20
-- Row 2: Invalid day (day_number < 1 violates check constraint)
insert into public.import_job_rows (job_id, row_number, action, payload)
values ('90000000-0000-0000-0000-000000000007', 1, 'create', '{"day_number": 20, "title": "Day 20 Valid"}'::jsonb),
       ('90000000-0000-0000-0000-000000000007', 2, 'create', '{"day_number": -5, "title": "Day Invalid Negative"}'::jsonb);

update public.import_jobs set status = 'validated' where id = '90000000-0000-0000-0000-000000000007';

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';
select public.approve_import_job('90000000-0000-0000-0000-000000000007');

-- Execute: Row 1 succeeds, Row 2 fails
select public.execute_import_job('90000000-0000-0000-0000-000000000007');

select is(
  (select status from public.import_jobs where id = '90000000-0000-0000-0000-000000000007'),
  'partially_failed'::public.import_status,
  'Test 25: Partial failure sets job status to partially_failed'
);

select is(
  (select (checkpoint->>'batch_failed')::integer from public.import_jobs where id = '90000000-0000-0000-0000-000000000007'),
  1,
  'Test 26: Resumable checkpoint records failed count'
);

-- ---------------------------------------------------------------------------
-- Test 27: Resuming partially_failed job succeeds without duplicating applied rows
-- ---------------------------------------------------------------------------
-- Fix the payload for row 2 to make it valid Day 21
update public.import_job_rows
set payload = '{"day_number": 21, "title": "Day 21 Corrected"}'::jsonb
where job_id = '90000000-0000-0000-0000-000000000007' and row_number = 2;

-- Resume execution on the partially_failed job
select public.execute_import_job('90000000-0000-0000-0000-000000000007');

select is(
  (select status from public.import_jobs where id = '90000000-0000-0000-0000-000000000007'),
  'completed'::public.import_status,
  'Test 27: Resumed import job completes successfully'
);

-- ---------------------------------------------------------------------------
-- Test 28: Concurrency check: Cannot execute currently running job
-- ---------------------------------------------------------------------------
reset role;
update public.import_jobs set status = 'running' where id = '90000000-0000-0000-0000-000000000007';

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select throws_ok(
  $$ select public.execute_import_job('90000000-0000-0000-0000-000000000007') $$,
  'P0001',
  'Import job 90000000-0000-0000-0000-000000000007 is currently running',
  'Test 28: Concurrent execution on running job is strictly rejected'
);

reset role;
select * from finish();
rollback;
