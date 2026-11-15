-- Targeted security probes: private DEFINER mutators must not be client-callable;
-- ledgers, profiles, grants and audit remain closed to unauthorized writers.
begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local'),
  ('00000000-0000-0000-0000-0000000000c1', 'verifier@test.local');

insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-0000000000a2', 'governance', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000a3', 'platform_admin', 'global', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-0000000000c1', 'verification_lead', 'global', 'fixture',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now());

-- ---------------------------------------------------------------------------
-- Privilege inventory
-- ---------------------------------------------------------------------------

select ok(
  not has_function_privilege('authenticated', 'private.ensure_wallet(uuid)', 'execute'),
  'authenticated cannot execute private.ensure_wallet'
);

select ok(
  not has_function_privilege(
    'authenticated',
    'private.record_audit(text, text, uuid, uuid, text, uuid, jsonb, text)',
    'execute'
  ),
  'authenticated cannot execute private.record_audit'
);

select ok(
  not has_function_privilege(
    'authenticated',
    'private.apply_repository_classification(uuid, public.repository_category, text, timestamptz, uuid, uuid)',
    'execute'
  ),
  'authenticated cannot execute private.apply_repository_classification'
);

select ok(
  not has_function_privilege('authenticated', 'private.require_role(public.app_role[], uuid, uuid, uuid, uuid, uuid, uuid)', 'execute'),
  'authenticated cannot execute private.require_role directly'
);

select ok(
  has_function_privilege('authenticated', 'private.has_role(public.app_role[], uuid, uuid, uuid, uuid, uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'private.owns_wallet(uuid)', 'execute'),
  'authenticated retains execute on RLS predicate helpers'
);

select ok(
  has_function_privilege('anon', 'private.path_uuid(text)', 'execute')
  and has_function_privilege('anon', 'private.is_item_published(uuid)', 'execute'),
  'anonymous retains execute on portfolio/storage RLS helpers only'
);

select ok(
  has_function_privilege('service_role', 'private.ensure_wallet(uuid)', 'execute')
  and has_function_privilege('service_role', 'private.record_audit(text, text, uuid, uuid, text, uuid, jsonb, text)', 'execute'),
  'service_role retains execute on private mutators for trusted workers'
);

-- ---------------------------------------------------------------------------
-- Live unauthorized paths as an ordinary student
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_ok(
  $$ select private.ensure_wallet('00000000-0000-0000-0000-0000000000b2') $$,
  '42501', null,
  'student cannot create another user''s wallet via private.ensure_wallet'
);

select throws_ok(
  $$ select private.record_audit('forged_audit', 'profiles', '00000000-0000-0000-0000-0000000000b2', null, 'forged') $$,
  '42501', null,
  'student cannot forge audit events via private.record_audit'
);

select throws_ok(
  $$ insert into public.xp_transactions (wallet_id, amount, kind, created_by)
     values (gen_random_uuid(), 9999, 'contribution_award', '00000000-0000-0000-0000-0000000000b1') $$,
  '42501', null,
  'student cannot insert XP ledger rows directly'
);

select throws_ok(
  $$ insert into public.vc_transactions (wallet_id, amount, kind, created_by)
     values (gen_random_uuid(), 9999, 'contribution_award', '00000000-0000-0000-0000-0000000000b1') $$,
  '42501', null,
  'student cannot insert VC ledger rows directly'
);

select throws_ok(
  $$ insert into public.audit_events (actor_id, action, entity_table, entity_id)
     values ('00000000-0000-0000-0000-0000000000b1', 'direct_audit', 'profiles', '00000000-0000-0000-0000-0000000000b1') $$,
  '42501', null,
  'student cannot insert audit_events directly'
);

select throws_ok(
  $$ insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status)
     values ('00000000-0000-0000-0000-0000000000b1', 'platform_admin', 'global', 'self',
             '00000000-0000-0000-0000-0000000000b1', 'active') $$,
  '42501', null,
  'student cannot insert an active role grant for themselves'
);

select is(
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000b2'),
  0::bigint,
  'student cannot read an unrelated profile'
);

select lives_ok(
  $$ update public.profiles set display_name = 'self-ok' where id = '00000000-0000-0000-0000-0000000000b1' $$,
  'student can update their own profile'
);

update public.profiles set full_name = 'HACKED' where id = '00000000-0000-0000-0000-0000000000b2';

select is(
  (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000b2' and full_name = 'HACKED'),
  0::bigint,
  'student cannot modify another user''s profile'
);

reset role;

-- Trusted DEFINER RPCs can still use revoked private helpers.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select lives_ok(
  $$ select public.request_role_grant(
       '00000000-0000-0000-0000-0000000000c1', 'scorer', 'global', null, 'security test grant') $$,
  'governance RPC still works after private execute hardening'
);

select * from finish();
rollback;
