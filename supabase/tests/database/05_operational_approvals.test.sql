-- F38 Shared Operational Approval Framework: Authorization & Regression Tests
begin;

create extension if not exists pgtap with schema extensions;

select plan(35);

-- ---------------------------------------------------------------------------
-- Fixtures (created as migration owner, bypassing RLS)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'fin1@test.local'),
  ('00000000-0000-0000-0000-0000000000a5', 'mentor1@test.local'),
  ('00000000-0000-0000-0000-0000000000a6', 'mentor2@test.local'),
  ('00000000-0000-0000-0000-0000000000a7', 'mentor_other@test.local'),
  ('00000000-0000-0000-0000-0000000000a8', 'revoked_mentor@test.local'),
  ('00000000-0000-0000-0000-0000000000a9', 'expired_mentor@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local');

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[]),
  ('20000000-0000-0000-0000-000000000002', 'C02', 'Cohort 02', 2, array[1]::smallint[]);

insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at, valid_from, valid_until, revoked_by, revoked_at, revoke_reason) values
  ('00000000-0000-0000-0000-0000000000a1', 'governance', 'global', null, 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a2', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a2', 'governance', 'global', null, 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a3', 'platform_admin', 'global', null, 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a4', 'finance_lead', 'cohort', '20000000-0000-0000-0000-000000000001', 'finance C01',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a5', 'mentor', 'cohort', '20000000-0000-0000-0000-000000000001', 'mentor 1 C01',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a6', 'mentor', 'cohort', '20000000-0000-0000-0000-000000000001', 'mentor 2 C01',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a7', 'mentor', 'cohort', '20000000-0000-0000-0000-000000000002', 'mentor C02',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now(), now(), null, null, null, null),
  ('00000000-0000-0000-0000-0000000000a8', 'mentor', 'cohort', '20000000-0000-0000-0000-000000000001', 'revoked mentor',
   '00000000-0000-0000-0000-0000000000a3', 'revoked', '00000000-0000-0000-0000-0000000000a1', now(), now(), null,
   '00000000-0000-0000-0000-0000000000a1', now(), 'revoked for testing'),
  ('00000000-0000-0000-0000-0000000000a9', 'mentor', 'cohort', '20000000-0000-0000-0000-000000000001', 'expired mentor',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now(),
   now() - interval '2 days', now() - interval '1 day', null, null, null);

-- ===========================================================================
-- Test 1: Non-staff request creation (rejected by RLS WITH CHECK)
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_ok(
  $$ insert into public.approval_requests (id, kind, title, approver_role, cohort_id, requested_by)
     values ('30000000-0000-0000-0000-000000000001', 'stock_exception', 'Student Stock Request', 'governance',
             '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1') $$,
  '42501', null,
  'Test 1: Non-staff user without any active role cannot create an approval request'
);

-- ===========================================================================
-- Test 2: Staff request creation (allowed for staff holding active role)
-- ===========================================================================
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.approval_requests (id, kind, title, approver_role, cohort_id, requested_by, payload)
     values ('30000000-0000-0000-0000-000000000002', 'stock_exception', 'Workshop Hardware Exception', 'mentor',
             '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a5',
             '{"reason": "Need extra microcontrollers"}'::jsonb) $$,
  'Test 2: Staff user holding active role can create an approval request'
);

-- Subject reference pairing constraint
select throws_ok(
  $$ insert into public.approval_requests (id, kind, title, approver_role, cohort_id, requested_by, subject_table, subject_id)
     values ('30000000-0000-0000-0000-000000000003', 'stock_exception', 'Dangling subject table', 'mentor',
             '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a5',
             'budget_lines', null) $$,
  '23514', null,
  'Test 2b: Subject table without subject ID violates subject pairing constraint'
);

-- ===========================================================================
-- Test 3: Request ownership & isolation
-- ===========================================================================
-- Mentor 1 (requester) can see own request
select is(
  (select count(*)::int from public.approval_requests where id = '30000000-0000-0000-0000-000000000002'),
  1,
  'Test 3a: Requester can see their own approval request'
);

-- Mentor Other (Cohort 2) is neither requester nor approver for this cohort request
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a7", "role": "authenticated"}';
select is(
  (select count(*)::int from public.approval_requests where id = '30000000-0000-0000-0000-000000000002'),
  0,
  'Test 3b: Staff from unrelated cohort cannot see another cohort request'
);

-- ===========================================================================
-- Test 4: Unauthorized approval reads (non-staff student)
-- ===========================================================================
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';
select is(
  (select count(*)::int from public.approval_requests where id = '30000000-0000-0000-0000-000000000002'),
  0,
  'Test 4: Non-staff learner cannot read approval requests'
);

-- ===========================================================================
-- Test 5: Authorized approver reads (in-scope approver and governance)
-- ===========================================================================
-- Mentor 2 holds role 'mentor' for Cohort 1 (matching approver_role and cohort_id)
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';
select is(
  (select count(*)::int from public.approval_requests where id = '30000000-0000-0000-0000-000000000002'),
  1,
  'Test 5a: Scoped approver can read requests routed to their role in their cohort'
);

-- Governance user holds global governance role and can read any approval request
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select is(
  (select count(*)::int from public.approval_requests where id = '30000000-0000-0000-0000-000000000002'),
  1,
  'Test 5b: Governance can read approval requests across cohorts'
);

-- ===========================================================================
-- Test 6: Requester self-approval rejected (Separation of Duties)
-- ===========================================================================
-- Mentor 1 (requester) also holds 'mentor' role in Cohort 1, but must recuse
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select throws_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000002', 1, 'approved', 'Self approving') $$,
  '42501',
  'Separation of duties: requesters must recuse from their own approval',
  'Test 6: Requester cannot decide their own approval request'
);

-- ===========================================================================
-- Test 7: Direct UPDATE to 'approved' by requester rejected by trigger
-- ===========================================================================
select throws_ok(
  $$ update public.approval_requests set status = 'approved' where id = '30000000-0000-0000-0000-000000000002' $$,
  'P0001',
  'Use decide_approval_request to decide or withdraw_approval_request to withdraw',
  'Test 7: Direct API update of approval status is rejected by trigger'
);

-- ===========================================================================
-- Test 8: Out-of-scope approver rejected
-- ===========================================================================
-- Mentor Other is a mentor in Cohort 2, not Cohort 1
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a7", "role": "authenticated"}';
select throws_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000002', 1, 'approved', 'Cohort 2 mentor deciding Cohort 1') $$,
  '42501', null,
  'Test 8: Approver outside the scoped cohort is rejected'
);

-- ===========================================================================
-- Test 9: Valid approval transitions status to 'approved' and records decision
-- ===========================================================================
-- Mentor 2 is independent mentor in Cohort 1
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';
select lives_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000002', 1, 'approved', 'Hardware exception justified for workshop') $$,
  'Test 9a: Authorized independent approver can approve request'
);

select is(
  (select status::text from public.approval_requests where id = '30000000-0000-0000-0000-000000000002'),
  'approved',
  'Test 9b: Approval request status transitioned to approved'
);

select is(
  (select count(*)::int from public.approval_decisions
   where request_id = '30000000-0000-0000-0000-000000000002' and decision = 'approved'
     and decided_by = '00000000-0000-0000-0000-0000000000a6'),
  1,
  'Test 9c: An approval_decision row is recorded with the deciding actor'
);

-- ===========================================================================
-- Test 10: Duplicate approval rejected (not awaiting a decision)
-- ===========================================================================
select throws_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000002', 1, 'approved', 'Second approval attempt') $$,
  'P0001',
  'Approval request 30000000-0000-0000-0000-000000000002 is not awaiting a decision',
  'Test 10: Cannot decide an already approved request'
);

-- ===========================================================================
-- Test 11: Stale request version rejection
-- ===========================================================================
-- Create a new request for version testing
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
insert into public.approval_requests (id, kind, title, approver_role, cohort_id, requested_by, payload)
values ('30000000-0000-0000-0000-000000000011', 'stock_exception', 'Stale version test request', 'mentor',
        '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a5', '{"v": 1}'::jsonb);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';
select throws_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000011', 99, 'approved', 'Wrong version') $$,
  'P0001',
  'Stale request: version 99 was reviewed but the current version is 1',
  'Test 11: Passing outdated request version is rejected'
);

-- ===========================================================================
-- Test 12: Changes-requested and resubmission lifecycle
-- ===========================================================================
-- Approver requests changes
select lives_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000011', 1, 'changes_requested', 'Need more details on quantity') $$,
  'Test 12a: Approver can request changes'
);

select is(
  (select status::text from public.approval_requests where id = '30000000-0000-0000-0000-000000000011'),
  'changes_requested',
  'Test 12b: Request status becomes changes_requested'
);

-- Requester updates the payload to address feedback
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
update public.approval_requests
set payload = '{"v": 2, "quantity": 10}'::jsonb
where id = '30000000-0000-0000-0000-000000000011';

select is(
  (select (request_version, status::text) from public.approval_requests where id = '30000000-0000-0000-0000-000000000011'),
  row(2, 'submitted'::text),
  'Test 12c: Editing payload auto-increments request_version to 2 and resets status to submitted'
);

-- Approver approves version 2
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';
select lives_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000011', 2, 'approved', 'Quantity details acceptable') $$,
  'Test 12d: Approver can approve the resubmitted request version 2'
);

-- ===========================================================================
-- Test 13: Request immutability after decision
-- ===========================================================================
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select throws_ok(
  $$ update public.approval_requests set title = 'Mutated after approval' where id = '30000000-0000-0000-0000-000000000002' $$,
  'P0001',
  'Decided approval requests are immutable',
  'Test 13: Decided approval request cannot be modified'
);

-- ===========================================================================
-- Test 14: Decision row cannot be modified or deleted (append-only)
-- ===========================================================================
reset role;

select throws_ok(
  $$ update public.approval_decisions set reason = 'Tampered' where request_id = '30000000-0000-0000-0000-000000000002' $$,
  'P0001',
  'UPDATE on public.approval_decisions is not allowed: records are append-only',
  'Test 14a: approval_decisions rows cannot be updated'
);

select throws_ok(
  $$ delete from public.approval_decisions where request_id = '30000000-0000-0000-0000-000000000002' $$,
  'P0001',
  'DELETE on public.approval_decisions is not allowed: records are append-only',
  'Test 14b: approval_decisions rows cannot be deleted'
);

-- ===========================================================================
-- Test 15: Role revocation and expiry blocks approver at decision time
-- ===========================================================================
-- Insert fresh request for testing revocation and expiry
insert into public.approval_requests (id, kind, title, approver_role, cohort_id, requested_by)
values ('30000000-0000-0000-0000-000000000015', 'stock_exception', 'Revocation test request', 'mentor',
        '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a5');

-- Revoked mentor attempts decision
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a8", "role": "authenticated"}';
select throws_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000015', 1, 'approved', 'Revoked approver deciding') $$,
  '42501', null,
  'Test 15a: User with revoked role grant cannot decide an approval request'
);

-- Expired mentor attempts decision
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a9", "role": "authenticated"}';
select throws_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000015', 1, 'approved', 'Expired approver deciding') $$,
  '42501', null,
  'Test 15b: User with expired role grant cannot decide an approval request'
);

-- ===========================================================================
-- Test 16: Audit event generation for decisions
-- ===========================================================================
reset role;

select is(
  (select count(*)::int from public.audit_events
   where entity_table = 'approval_requests' and entity_id = '30000000-0000-0000-0000-000000000002'
     and action = 'approval.approved'),
  1,
  'Test 16: An audit event is generated on approval decision'
);

-- ===========================================================================
-- Test 17: Withdrawal behavior and audit history
-- ===========================================================================
-- Create request for withdrawal test
insert into public.approval_requests (id, kind, title, approver_role, cohort_id, requested_by)
values ('30000000-0000-0000-0000-000000000017', 'stock_exception', 'Withdrawal test request', 'mentor',
        '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a5');

-- Non-owner/non-admin cannot withdraw
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';
select throws_ok(
  $$ select public.withdraw_approval_request('30000000-0000-0000-0000-000000000017', 'Stranger withdrawing') $$,
  '42501',
  'Not authorized to withdraw this approval request',
  'Test 17a: Non-owner/non-admin cannot withdraw an approval request'
);

-- Direct API update to 'withdrawn' is rejected by trigger
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';
select throws_ok(
  $$ update public.approval_requests set status = 'withdrawn' where id = '30000000-0000-0000-0000-000000000017' $$,
  'P0001',
  'Use decide_approval_request to decide or withdraw_approval_request to withdraw',
  'Test 17b: Direct API update to withdrawn status is rejected by trigger'
);

-- Requester withdraws via standardized RPC
select lives_ok(
  $$ select public.withdraw_approval_request('30000000-0000-0000-0000-000000000017', 'Parts sourced elsewhere') $$,
  'Test 17c: Requester can withdraw approval request via withdraw_approval_request RPC'
);

select is(
  (select status::text from public.approval_requests where id = '30000000-0000-0000-0000-000000000017'),
  'withdrawn',
  'Test 17d: Request status transitioned to withdrawn'
);

reset role;
select is(
  (select count(*)::int from public.audit_events
   where entity_table = 'approval_requests' and entity_id = '30000000-0000-0000-0000-000000000017'
     and action = 'approval.withdrawn'),
  1,
  'Test 17e: An audit event is generated on request withdrawal'
);

-- Withdrawn request cannot be withdrawn again or decided
select throws_ok(
  $$ select public.withdraw_approval_request('30000000-0000-0000-0000-000000000017', 'Withdraw again') $$,
  'P0001',
  'Approval request 30000000-0000-0000-0000-000000000017 is already withdrawn and cannot be withdrawn',
  'Test 17f: Already withdrawn request cannot be withdrawn again'
);

-- ===========================================================================
-- Test 18: Approval routing authorization gap demonstration
-- Demonstrates that any staff role can create a budget approval with approver_role='mentor',
-- which another mentor can approve, creating a valid approved budget sign-off without finance/governance.
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.approval_requests (id, kind, title, approver_role, cohort_id, requested_by)
     values ('30000000-0000-0000-0000-000000000018', 'budget', 'Mentor Budget Bypass', 'mentor',
             '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a5') $$,
  'Test 18a: Routing gap reproduction: Staff user can set approver_role=mentor for a budget request'
);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';
select lives_ok(
  $$ select public.decide_approval_request('30000000-0000-0000-0000-000000000018', 1, 'approved', 'Mentor approves fellow mentor budget') $$,
  'Test 18b: Fellow mentor can approve the budget request'
);

reset role;
select is(
  (select private.is_approved_request('30000000-0000-0000-0000-000000000018', 'budget')),
  true,
  'Test 18c: is_approved_request returns true for mentor-approved budget line, proving the authorization gap'
);

select * from finish();
rollback;
