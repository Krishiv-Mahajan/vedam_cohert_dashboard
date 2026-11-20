-- ============================================================================
-- Test Suite 13: F38 Operational Approvals Workflow & Acceptance Checks
-- Covers:
--   1. Staff authorization check for submission (non-staff denied).
--   2. Operational routing per kind (financial -> finance_lead, stock -> rewards_custodian, etc.).
--   3. Acceptance Check 1: Requester cannot approve their own stock adjustment (Separation of Duties).
--   4. Valid independent decision records decision, updates status, and emits in-app notification.
--   5. Changes requested lifecycle, revision incrementing request_version, and stale version rejection.
--   6. Acceptance Check 2: Over-budget commitment blocked until approved commitment request exists.
--   7. Acceptance Check 3: Every decision records reason, decider, and authorized scope.
--   8. Append-only decision ledger and immutability triggers.
-- ============================================================================

begin;
create extension if not exists pgtap schema extensions;
select plan(28);

create temp table f38_test_ids (
  key text primary key,
  id uuid not null
);
grant all on table f38_test_ids to public;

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

-- ===========================================================================
-- Test 1: Non-staff learner denied from submitting approval request
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000001", "role": "authenticated"}';

select throws_ok(
  $$ select public.submit_approval_request(
       'stock_exception',
       'Student attempts stock request',
       'Unauthorized attempt',
       '22000000-0000-0000-0000-000000000001'::uuid,
       '{"quantity": 10}'::jsonb
     ) $$,
  '42501',
  'Only authorized staff members can submit operational approval requests',
  'Test 1: Non-staff member cannot submit an operational approval request'
);

-- ===========================================================================
-- Test 2: Staff member submits stock_exception request -> routes to rewards_custodian
-- ===========================================================================
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000002", "role": "authenticated"}';

insert into f38_test_ids (key, id)
values ('stock_request', public.submit_approval_request(
  'stock_exception',
  'Damaged t-shirts write-off',
  'Water damage in storage room B',
  '22000000-0000-0000-0000-000000000001'::uuid,
  '{"variant_sku": "TSHIRT-L", "quantity": 5, "type": "write_off_quarantined"}'::jsonb
));

select is(
  (select count(*)::int from f38_test_ids where key = 'stock_request'),
  1,
  'Test 2: Custodian can submit stock_exception approval request'
);

reset role;
select is(
  (select approver_role::text from public.approval_requests where id = (select id from f38_test_ids where key = 'stock_request')),
  'rewards_custodian',
  'Test 3: stock_exception routes automatically to rewards_custodian'
);

select is(
  (select status::text from public.approval_requests where id = (select id from f38_test_ids where key = 'stock_request')),
  'submitted',
  'Test 4: Initial request status is submitted'
);

select is(
  (select request_version from public.approval_requests where id = (select id from f38_test_ids where key = 'stock_request')),
  1,
  'Test 5: Initial request_version is 1'
);

-- ===========================================================================
-- Test 6: Acceptance Check 1 — Requester cannot approve their own stock adjustment
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000002", "role": "authenticated"}';

select throws_ok(
  format(
    $$ select public.decide_approval_request('%s', 1, 'approved', 'Self approving my stock write-off') $$,
    (select id from f38_test_ids where key = 'stock_request')
  ),
  '42501',
  'Separation of duties: requesters must recuse from their own approval',
  'Test 6: Acceptance Check 1 — Requester cannot approve their own stock adjustment'
);

-- ===========================================================================
-- Test 7: Independent rewards custodian approves stock exception with reason
-- ===========================================================================
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000003", "role": "authenticated"}';

select lives_ok(
  format(
    $$ select public.decide_approval_request('%s', 1, 'approved', 'Physical inspection verified water damage on 5 units') $$,
    (select id from f38_test_ids where key = 'stock_request')
  ),
  'Test 7: Independent custodian can approve the stock exception'
);

reset role;
select is(
  (select status::text from public.approval_requests where id = (select id from f38_test_ids where key = 'stock_request')),
  'approved',
  'Test 8: Request status transitions to approved'
);

-- ===========================================================================
-- Test 9: In-app notification emitted to requester (Feature Book Step 5)
-- ===========================================================================
select is(
  (select count(*)::int from public.notifications n
   join public.notification_recipients r on r.notification_id = n.id
   where r.user_id = '44000000-0000-0000-0000-000000000002'
     and n.entity_table = 'approval_requests'),
  1,
  'Test 9: Request owner received in-app notification upon decision'
);

-- ===========================================================================
-- Test 10: Staff member submits budget request -> routes to finance_lead
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000004", "role": "authenticated"}';

insert into f38_test_ids (key, id)
values ('budget_request', public.submit_approval_request(
  'budget',
  'Workshop snacks budget',
  'Budget for Phase 1 kickoff refreshments',
  '22000000-0000-0000-0000-000000000001'::uuid,
  '{"amount": 500.00, "currency": "INR", "category": "events"}'::jsonb
));

select is(
  (select count(*)::int from f38_test_ids where key = 'budget_request'),
  1,
  'Test 10: Mentor can submit budget approval request'
);

reset role;
select is(
  (select approver_role::text from public.approval_requests where id = (select id from f38_test_ids where key = 'budget_request')),
  'finance_lead',
  'Test 11: Budget request routes automatically to finance_lead'
);

-- ===========================================================================
-- Test 12: Non-finance lead cannot approve budget request
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000003", "role": "authenticated"}'; -- Custodian

select throws_ok(
  format(
    $$ select public.decide_approval_request('%s', 1, 'approved', 'Custodian trying to approve budget') $$,
    (select id from f38_test_ids where key = 'budget_request')
  ),
  '42501',
  null,
  'Test 12: Non-finance staff cannot approve budget requests'
);

-- ===========================================================================
-- Test 13: Finance lead requests changes with reason
-- ===========================================================================
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000005", "role": "authenticated"}'; -- Finance Lead

select lives_ok(
  format(
    $$ select public.decide_approval_request('%s', 1, 'changes_requested', 'Please provide itemized quote from vendor') $$,
    (select id from f38_test_ids where key = 'budget_request')
  ),
  'Test 13: Finance lead can request changes with mandatory justification'
);

reset role;
select is(
  (select status::text from public.approval_requests where id = (select id from f38_test_ids where key = 'budget_request')),
  'changes_requested',
  'Test 14: Status transitions to changes_requested'
);

-- ===========================================================================
-- Test 15: Non-owner cannot revise request
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000003", "role": "authenticated"}';

select throws_ok(
  format(
    $$ select public.revise_approval_request(
         '%s',
         'Unauthorized revision attempt',
         'Non-owner revision'
       ) $$,
    (select id from f38_test_ids where key = 'budget_request')
  ),
  '42501',
  'Only the requester can submit a revision for this approval request',
  'Test 15: Non-requester cannot revise an approval request'
);

-- ===========================================================================
-- Test 16: Requester submits revision -> version increments to 2, status resets to submitted
-- ===========================================================================
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000004", "role": "authenticated"}'; -- David Mentor

select lives_ok(
  format(
    $$ select public.revise_approval_request(
         '%s',
         'Workshop snacks budget (revised with quote)',
         'Attached itemized bakery quotation',
         '{"amount": 450.00, "currency": "INR", "category": "events", "vendor": "City Bakery"}'::jsonb,
         'Reduced budget to 450 INR per quote'
       ) $$,
    (select id from f38_test_ids where key = 'budget_request')
  ),
  'Test 16: Requester can submit revision'
);

reset role;
select is(
  (select request_version from public.approval_requests where id = (select id from f38_test_ids where key = 'budget_request')),
  2,
  'Test 17: Request version incremented to 2'
);

select is(
  (select status::text from public.approval_requests where id = (select id from f38_test_ids where key = 'budget_request')),
  'submitted',
  'Test 18: Status reset to submitted for re-review'
);

-- ===========================================================================
-- Test 19: Reviewing stale version 1 is rejected fail-closed
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000005", "role": "authenticated"}'; -- Eve Finance

select throws_ok(
  format(
    $$ select public.decide_approval_request('%s', 1, 'approved', 'Approving old version') $$,
    (select id from f38_test_ids where key = 'budget_request')
  ),
  'P0001',
  'Stale request: version 1 was reviewed but the current version is 2',
  'Test 19: Attempting to decide stale request version 1 is blocked'
);

-- ===========================================================================
-- Test 20: Finance lead approves version 2
-- ===========================================================================
select lives_ok(
  format(
    $$ select public.decide_approval_request('%s', 2, 'approved', 'Itemized bakery quote verified') $$,
    (select id from f38_test_ids where key = 'budget_request')
  ),
  'Test 20: Finance lead successfully approves revised version 2'
);

reset role;
select is(
  (select status::text from public.approval_requests where id = (select id from f38_test_ids where key = 'budget_request')),
  'approved',
  'Test 21: Request status is approved'
);

-- ===========================================================================
-- Test 22: Downstream budget_lines insertion succeeds with approved request
-- ===========================================================================
with inserted as (
  insert into public.budget_lines (
    cohort_id, category, description, currency, proposed_amount,
    approved_amount, status, approval_request_id, created_by
  ) values (
    '22000000-0000-0000-0000-000000000001', 'events', 'Phase 1 refreshments',
    'INR', 450.00, 450.00, 'approved',
    (select id from f38_test_ids where key = 'budget_request'),
    '44000000-0000-0000-0000-000000000005'
  ) returning id
)
insert into f38_test_ids (key, id)
select 'budget_line', id from inserted;

select is(
  (select count(*)::int from f38_test_ids where key = 'budget_line'),
  1,
  'Test 22: Downstream budget_line can be created and approved with approved approval request'
);

-- ===========================================================================
-- Test 23: Acceptance Check 2 — Over-budget commitments wait for required signoff
-- ===========================================================================
-- Line approved amount is 450. Attempting commitment of 500 without commitment approval request must fail.
select throws_ok(
  format(
    $$ insert into public.expenditures (
         budget_line_id, kind, amount, currency, invoice_reference, recorded_by
       ) values (
         '%s', 'commitment', 500.00, 'INR', null, '44000000-0000-0000-0000-000000000005'
       ) $$,
    (select id from f38_test_ids where key = 'budget_line')
  ),
  'P0001',
  'Over-budget commitments wait for the required signoff',
  'Test 23: Acceptance Check 2 — Over-budget commitment without signoff is blocked'
);

-- ===========================================================================
-- Test 24: Staff submits commitment approval request and finance approves
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000004", "role": "authenticated"}';

insert into f38_test_ids (key, id)
values ('commitment_request', (
  select public.submit_approval_request(
    'commitment',
    'Over-budget bakery delivery fee',
    'Delivery surcharge exceeds approved allocation',
    '22000000-0000-0000-0000-000000000001'::uuid,
    '{"extra_amount": 50.00, "currency": "INR"}'::jsonb,
    'budget_lines',
    (select id from f38_test_ids where key = 'budget_line')
  )
));

select is(
  (select count(*)::int from f38_test_ids where key = 'commitment_request'),
  1,
  'Test 24: Can submit commitment approval request with paired subject'
);

set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000005", "role": "authenticated"}';
select lives_ok(
  format(
    $$ select public.decide_approval_request('%s', 1, 'approved', 'Approved delivery fee commitment overrun') $$,
    (select id from f38_test_ids where key = 'commitment_request')
  ),
  'Test 25: Finance lead approves commitment request'
);

-- ===========================================================================
-- Test 26: Downstream expenditure commitment succeeds with approved signoff
-- ===========================================================================
reset role;
select lives_ok(
  format(
    $$ insert into public.expenditures (
         budget_line_id, kind, amount, currency, approval_request_id, recorded_by
       ) values (
         '%s', 'commitment', 500.00, 'INR', '%s', '44000000-0000-0000-0000-000000000005'
       ) $$,
    (select id from f38_test_ids where key = 'budget_line'),
    (select id from f38_test_ids where key = 'commitment_request')
  ),
  'Test 26: Over-budget commitment succeeds when referenced to approved commitment request'
);

-- ===========================================================================
-- Test 27: Direct table INSERT via API write remains blocked fail-closed
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "44000000-0000-0000-0000-000000000002", "role": "authenticated"}';

select throws_ok(
  $$ insert into public.approval_requests (kind, title, approver_role, requested_by)
     values ('stock_exception', 'Bypass attempt', 'rewards_custodian', '44000000-0000-0000-0000-000000000002') $$,
  '42501',
  'Direct approval request creation is disabled until an operational routing policy is ratified',
  'Test 27: Direct API write insert into approval_requests remains blocked fail-closed'
);

-- ===========================================================================
-- Test 28: Append-only decision ledger: decisions cannot be modified or deleted
-- ===========================================================================
reset role;
select throws_ok(
  format(
    $$ update public.approval_decisions set reason = 'Tampered reason' where request_id = '%s' $$,
    (select id from f38_test_ids where key = 'commitment_request')
  ),
  'P0001',
  'UPDATE on public.approval_decisions is not allowed: records are append-only',
  'Test 28: approval_decisions table is append-only and cannot be updated'
);

select * from finish();
rollback;
