-- F31 Scoped Roles & Access: End-to-end authorization, separation of duties, and lifecycle tests.
begin;

create extension if not exists pgtap with schema extensions;

select plan(31);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local')
on conflict (id) do nothing;

insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a2', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a3', 'platform_admin', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now());

-- ---------------------------------------------------------------------------
-- Section 1: Unauthenticated callers
-- ---------------------------------------------------------------------------

set local role anon;

select throws_ok(
  $$ select public.request_role_grant('00000000-0000-0000-0000-0000000000b1'::uuid, 'mentor', 'global', null, 'test') $$,
  '42501', null,
  'Test 1a: Anonymous caller cannot request a role grant'
);

select throws_ok(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000001'::uuid, true, 'test') $$,
  '42501', null,
  'Test 1b: Anonymous caller cannot decide a role grant'
);

select throws_ok(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000001'::uuid, 'test') $$,
  '42501', null,
  'Test 1c: Anonymous caller cannot revoke a role grant'
);

-- ---------------------------------------------------------------------------
-- Section 2: Ordinary user callers
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_ok(
  $$ select public.request_role_grant('00000000-0000-0000-0000-0000000000b1'::uuid, 'mentor', 'global', null, 'test') $$,
  '42501', null,
  'Test 2a: Ordinary user cannot request a role grant'
);

select throws_ok(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000001'::uuid, true, 'test') $$,
  '42501', null,
  'Test 2b: Ordinary user cannot decide a role grant'
);

select throws_ok(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000001'::uuid, 'test') $$,
  '42501', null,
  'Test 2c: Ordinary user cannot revoke a role grant'
);

-- ---------------------------------------------------------------------------
-- Section 3: Platform admin restrictions
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';

select throws_ok(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000001'::uuid, true, 'test') $$,
  '42501', null,
  'Test 3a: Platform admin cannot decide role grants (governance only)'
);

select throws_ok(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000003'::uuid, 'self-revoke') $$,
  '42501', null,
  'Test 3b: Platform admin cannot revoke their own role grant'
);

-- ---------------------------------------------------------------------------
-- Section 4: Governance separation of duties
-- ---------------------------------------------------------------------------

reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status) values
  ('00000000-0000-0000-0000-000000000010', '00000000-0000-0000-0000-0000000000a1', 'scorer', 'global', 'grantee is gov1',
   '00000000-0000-0000-0000-0000000000a2', 'pending_approval'),
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', 'requester is gov1',
   '00000000-0000-0000-0000-0000000000a1', 'pending_approval');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select throws_ok(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000001'::uuid, 'self-revoke') $$,
  '42501', null,
  'Test 4a: Governance member cannot revoke their own role grant'
);

select throws_ok(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000010'::uuid, true, 'self-approve') $$,
  '42501', null,
  'Test 4b: Governance member cannot approve their own grant (grantee recusal)'
);

select throws_ok(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000011'::uuid, true, 'self-approve') $$,
  '42501', null,
  'Test 4c: Governance member cannot approve their own request (requester recusal)'
);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select lives_ok(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000011'::uuid, true, 'independent approval by gov2') $$,
  'Test 4d: Independent governance member can approve pending grant'
);

-- ---------------------------------------------------------------------------
-- Section 5: Idempotency, safe failures, and nonexistent IDs
-- ---------------------------------------------------------------------------

select throws_like(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000011'::uuid, true, 'repeated decision') $$,
  '%is not awaiting approval%',
  'Test 5a: Repeated decision on already-decided grant fails safely'
);

select throws_like(
  $$ select public.decide_role_grant('99999999-9999-9999-9999-999999999999'::uuid, true, 'nonexistent') $$,
  '%is not awaiting approval%',
  'Test 5b: Nonexistent grant ID on decide_role_grant fails safely'
);

select throws_like(
  $$ select public.revoke_role_grant('99999999-9999-9999-9999-999999999999'::uuid, 'nonexistent') $$,
  '%is not active%',
  'Test 5c: Nonexistent grant ID on revoke_role_grant fails safely'
);

select lives_ok(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000011'::uuid, 'valid revocation by gov2') $$,
  'Test 5d: Valid revocation by independent governance member succeeds'
);

select throws_like(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000011'::uuid, 'repeat revocation') $$,
  '%is not active%',
  'Test 5e: Repeated revocation on already-revoked grant fails safely'
);

-- ---------------------------------------------------------------------------
-- Section 6: Reason validation (empty, whitespace, overlength)
-- ---------------------------------------------------------------------------

select throws_like(
  $$ select public.decide_role_grant('00000000-0000-0000-0000-000000000010'::uuid, true, '   ') $$,
  '%decision reason is required%',
  'Test 6a: Whitespace-only decision reason is rejected'
);

reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', 'active mentor',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now());

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select throws_like(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000012'::uuid, '   ') $$,
  '%revocation reason is required%',
  'Test 6b: Whitespace-only revocation reason is rejected'
);

select throws_like(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000012'::uuid, repeat('a', 1001)) $$,
  '%cannot exceed 1000 characters%',
  'Test 6c: Over-length revocation reason (> 1000 chars) is rejected'
);

-- ---------------------------------------------------------------------------
-- Section 7: Audit hygiene on expired-but-active grant
-- ---------------------------------------------------------------------------

reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at, valid_from, valid_until) values
  ('00000000-0000-0000-0000-000000000020', '00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', 'expired grant',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now() - interval '40 days', now() - interval '30 days', now() - interval '1 day');

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select lives_ok(
  $$ select public.revoke_role_grant('00000000-0000-0000-0000-000000000020'::uuid, 'audit hygiene: formal revocation with cause') $$,
  'Test 7a: Expired-but-active grant can be revoked by independent governance for audit hygiene'
);

reset role;
select results_eq(
  $$ select status, revoke_reason from public.role_grants where id = '00000000-0000-0000-0000-000000000020' $$,
  $$ values ('revoked'::public.role_grant_status, 'audit hygiene: formal revocation with cause'::text) $$,
  'Test 7b: Revoked expired grant records status=revoked and audit reason'
);

-- ---------------------------------------------------------------------------
-- Section 8: Table constraint enforcement on reasons
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at, decision_reason)
     values ('00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', 'valid reason',
             '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now(), '   ') $$,
  '23514', null,
  'Test 8a: Direct insert with whitespace-only decision_reason violates check constraint'
);

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at, revoke_reason, revoked_by, revoked_at)
     values ('00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', 'valid reason',
             '00000000-0000-0000-0000-0000000000a3', 'revoked', '00000000-0000-0000-0000-0000000000a1', now(),
             repeat('x', 1001), '00000000-0000-0000-0000-0000000000a1', now()) $$,
  '23514', null,
  'Test 8b: Direct insert with over-length revoke_reason violates check constraint'
);

-- ---------------------------------------------------------------------------
-- Section 9: Scope integrity constraints (role_grants_scope_check)
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status)
     values ('00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', '00000000-0000-0000-0000-0000000000c1'::uuid, 'invalid global',
             '00000000-0000-0000-0000-0000000000a3', 'pending_approval') $$,
  '23514', null,
  'Test 9a: Global scope with non-null scope_id violates role_grants_scope_check'
);

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status)
     values ('00000000-0000-0000-0000-0000000000b1', 'mentor', 'cohort', null, 'invalid cohort',
             '00000000-0000-0000-0000-0000000000a3', 'pending_approval') $$,
  '23503', null,
  'Test 9b: Non-global scope with null scope_id is rejected by validate_grant_scope'
);

-- ---------------------------------------------------------------------------
-- Section 10: Senior flag role restriction (role_grants_senior_check)
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status)
     values ('00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', true, 'senior mentor',
             '00000000-0000-0000-0000-0000000000a3', 'pending_approval') $$,
  '23514', null,
  'Test 10a: Setting is_senior=true on non-scorer role violates role_grants_senior_check'
);

-- ---------------------------------------------------------------------------
-- Section 11: Validity interval check (role_grants_validity_check)
-- ---------------------------------------------------------------------------

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, valid_from, valid_until, reason, requested_by, status)
     values ('00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', now(), now() - interval '1 day', 'past validity',
             '00000000-0000-0000-0000-0000000000a3', 'pending_approval') $$,
  '23514', null,
  'Test 11a: Setting valid_until <= valid_from violates role_grants_validity_check'
);

-- ---------------------------------------------------------------------------
-- Section 12: Immutability & deletion prevention (role_grants_forbid_delete)
-- ---------------------------------------------------------------------------

select throws_like(
  $$ delete from public.role_grants where id = '00000000-0000-0000-0000-000000000001' $$,
  '%DELETE on public.role_grants is not allowed%',
  'Test 12a: Direct DELETE on role_grants is blocked by role_grants_forbid_delete'
);

-- ---------------------------------------------------------------------------
-- Section 13: State transition guard (guard_role_grant_update)
-- ---------------------------------------------------------------------------

select throws_like(
  $$ update public.role_grants set status = 'active' where id = '00000000-0000-0000-0000-000000000011' $$,
  '%Invalid role grant transition revoked -> active%',
  'Test 13a: Revived grant from revoked to active is blocked by guard_role_grant_update'
);

reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at, decision_reason)
values ('00000000-0000-0000-0000-000000000099', '00000000-0000-0000-0000-0000000000b1', 'mentor', 'global', 'initial',
        '00000000-0000-0000-0000-0000000000a3', 'rejected', '00000000-0000-0000-0000-0000000000a1', now(), 'rejected');

select throws_like(
  $$ update public.role_grants set status = 'active' where id = '00000000-0000-0000-0000-000000000099' $$,
  '%Invalid role grant transition rejected -> active%',
  'Test 13b: Revived grant from rejected to active is blocked by guard_role_grant_update'
);

select * from finish();
rollback;
