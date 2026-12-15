begin;
select plan(24);

-- ===========================================================================
-- Test Suite 11: F36 Manage Personal and System Settings (X02 / A08)
-- ===========================================================================

-- Setup mock test users:
-- User 1: Ordinary student (Alice)
-- User 2: Ordinary student (Bob)
-- User 3: Platform Admin (Charlie)
-- User 4: Governance Lead (Dana)

insert into auth.users (id, email)
values
  ('11111111-1111-4111-a111-111111111111', 'alice.student@example.com'),
  ('22222222-2222-4222-a222-222222222222', 'bob.student@example.com'),
  ('33333333-3333-4333-a333-333333333333', 'charlie.admin@example.com'),
  ('44444444-4444-4444-a444-444444444444', 'dana.governance@example.com')
on conflict (id) do nothing;

insert into public.profiles (id, full_name, display_name)
values
  ('11111111-1111-4111-a111-111111111111', 'Alice Student', 'Alice'),
  ('22222222-2222-4222-a222-222222222222', 'Bob Student', 'Bob'),
  ('33333333-3333-4333-a333-333333333333', 'Charlie Admin', 'Charlie'),
  ('44444444-4444-4444-a444-444444444444', 'Dana Governance', 'Dana')
on conflict (id) do update set display_name = excluded.display_name, full_name = excluded.full_name;

-- Role grants: Charlie has platform_admin, Dana has governance
insert into public.role_grants (id, user_id, role, status, requested_by, decided_by, reason, scope_type)
values
  ('a3333333-0000-4000-a000-000000000001', '33333333-3333-4333-a333-333333333333', 'platform_admin', 'active', '11111111-1111-4111-a111-111111111111', '44444444-4444-4444-a444-444444444444', 'Platform Admin assignment', 'global'),
  ('a4444444-0000-4000-a000-000000000001', '44444444-4444-4444-a444-444444444444', 'governance', 'active', '11111111-1111-4111-a111-111111111111', '33333333-3333-4333-a333-333333333333', 'Governance assignment', 'global')
on conflict (id) do nothing;

-- Resolve D08 for GitHub and institutional identity fixtures
insert into public.policies (id, key, title) values
  ('10000000-0000-4000-a000-000000000001', 'auth_policy', 'Authentication Policy');

insert into public.policy_versions (id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001', 1, 'approved',
   '33333333-3333-4333-a333-333333333333', '44444444-4444-4444-a444-444444444444', now() - interval '10 days', now() - interval '10 days');

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = '11000000-0000-4000-a000-000000000001',
    resolved_by = '44444444-4444-4444-a444-444444444444',
    resolved_at = now() - interval '10 days'
where code = 'D08';

-- Insert institutional identity & github account fixtures for Alice
insert into public.institutional_identities (id, user_id, provider, subject, email, institution_name, status, verified_at)
values ('b1111111-0000-4000-a000-000000000001', '11111111-1111-4111-a111-111111111111', 'google_workspace', 'alice@univ.edu', 'alice@univ.edu', 'Vedam Tech', 'verified', now())
on conflict (id) do nothing;

insert into public.github_accounts (id, user_id, github_user_id, login, status)
values ('c1111111-0000-4000-a000-000000000001', '11111111-1111-4111-a111-111111111111', 888111, 'alice-oss', 'active')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 1. Secret storage constraints on system_settings
-- ---------------------------------------------------------------------------

-- 1.1 Secret in key is rejected by system_settings_no_secrets_check
select throws_matching(
  $$ insert into public.system_settings (key, value, description)
     values ('integrations.github_api_key', '{"enabled": true}'::jsonb, 'Leaked key') $$,
  'system_settings_no_secrets_check',
  'Test 1: Setting key containing "api_key" rejected by check constraint'
);

select throws_matching(
  $$ insert into public.system_settings (key, value, description)
     values ('integrations.service_role_token', '{"enabled": true}'::jsonb, 'Leaked token') $$,
  'system_settings_no_secrets_check',
  'Test 2: Setting key containing "service_role" rejected by check constraint'
);

-- 1.2 Secret in value is rejected by system_settings_value_no_secrets_check
select throws_matching(
  $$ insert into public.system_settings (key, value, description)
     values ('integrations.test_provider', '{"token": "bearer abcdef1234567890abcdef1234567890"}'::jsonb, 'Leaked bearer token') $$,
  'system_settings_value_no_secrets_check',
  'Test 3: Value containing bearer token string rejected by check constraint'
);

select throws_matching(
  $$ insert into public.system_settings (key, value, description)
     values ('integrations.test_provider', '{"role": "supabase_service_role"}'::jsonb, 'Leaked service role') $$,
  'system_settings_value_no_secrets_check',
  'Test 4: Value containing service_role rejected by check constraint'
);

-- ---------------------------------------------------------------------------
-- 2. RLS & Access Control on system_settings
-- ---------------------------------------------------------------------------

-- Switch to authenticated role
set local role authenticated;

-- 2.1 Ordinary user (Alice) cannot read system_settings
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-a111-111111111111"}', true);
select is(
  (select count(*) from public.system_settings),
  0::bigint,
  'Test 5: Ordinary student reads 0 rows from system_settings'
);

-- 2.2 Ordinary user cannot insert into system_settings
select throws_matching(
  $$ insert into public.system_settings (key, value) values ('app.test_key', '{"val": 1}'::jsonb) $$,
  'new row violates row-level security policy',
  'Test 6: Ordinary student cannot insert into system_settings'
);

-- 2.3 Platform Admin (Charlie) can read system_settings
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-a333-333333333333"}', true);
select ok(
  (select count(*) from public.system_settings) > 0,
  'Test 7: Platform admin can read system_settings under RLS'
);

-- 2.4 Governance Lead (Dana) can read system_settings
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-a444-444444444444"}', true);
select ok(
  (select count(*) from public.system_settings) > 0,
  'Test 8: Governance lead can read system_settings under RLS'
);

-- 2.5 Governance Lead cannot mutate system_settings (write is platform_admin only)
update public.system_settings
set value = '{"enabled": true, "notice": "Tampered"}'::jsonb
where key = 'app.maintenance_mode';

select is(
  (select (value ->> 'enabled')::boolean from public.system_settings where key = 'app.maintenance_mode'),
  false,
  'Test 9: Governance lead cannot mutate system_settings (0 rows updated under RLS)'
);

-- ---------------------------------------------------------------------------
-- 3. System settings mutation, revisions, and audit trail
-- ---------------------------------------------------------------------------

-- 3.1 Platform admin updates a setting successfully
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-a333-333333333333"}', true);

update public.system_settings
set value = '{"timeout_minutes": 180, "max_concurrent_sessions": 3, "require_mfa_for_staff": true}'::jsonb,
    updated_by = '33333333-3333-4333-a333-333333333333'
where key = 'app.session_policy';

-- 3.2 Verify revision was recorded automatically
select is(
  (select count(*) from public.system_setting_revisions where setting_key = 'app.session_policy'),
  2::bigint,
  'Test 10: Automatic system_setting_revisions row created on update'
);

select is(
  (select changed_by from public.system_setting_revisions where setting_key = 'app.session_policy' order by created_at desc limit 1),
  '33333333-3333-4333-a333-333333333333'::uuid,
  'Test 11: Revision records correct changed_by actor'
);

select is(
  (select (previous_value ->> 'timeout_minutes')::int from public.system_setting_revisions where setting_key = 'app.session_policy' order by created_at desc limit 1),
  120,
  'Test 12: Revision correctly preserves previous_value'
);

select is(
  (select (new_value ->> 'timeout_minutes')::int from public.system_setting_revisions where setting_key = 'app.session_policy' order by created_at desc limit 1),
  180,
  'Test 13: Revision correctly records new_value'
);

-- 3.3 Verify audit_events row was recorded automatically
reset role;
select is(
  (select count(*) from public.audit_events where entity_key = 'app.session_policy' and action = 'system_settings.update'),
  1::bigint,
  'Test 14: Audit event recorded for system_settings.update'
);

-- 3.4 Deleting from system_settings is forbidden
select throws_matching(
  $$ delete from public.system_settings where key = 'app.session_policy' $$,
  'DELETE on public.system_settings is not allowed',
  'Test 15: Deleting system setting is forbidden by trigger'
);

-- 3.5 Tampering with system_setting_revisions is forbidden
select throws_matching(
  $$ update public.system_setting_revisions set new_value = '{"hacked": true}'::jsonb $$,
  'UPDATE on public.system_setting_revisions is not allowed',
  'Test 16: Updating system_setting_revisions is forbidden by immutability trigger'
);

-- ---------------------------------------------------------------------------
-- 4. Notification Preferences & Decision D09 Guard
-- ---------------------------------------------------------------------------

-- Switch to Alice
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-a111-111111111111"}', true);

-- 4.1 Alice can save in-app notification preferences
insert into public.notification_preferences (user_id, category, in_app_enabled, email_enabled)
values ('11111111-1111-4111-a111-111111111111', 'announcements', true, false);

select is(
  (select in_app_enabled from public.notification_preferences where user_id = '11111111-1111-4111-a111-111111111111' and category = 'announcements'),
  true,
  'Test 17: User can configure in_app notification preference'
);

-- 4.2 Alice cannot configure Bob's notification preferences
select throws_matching(
  $$ insert into public.notification_preferences (user_id, category, in_app_enabled, email_enabled)
     values ('22222222-2222-4222-a222-222222222222', 'announcements', true, false) $$,
  'new row violates row-level security policy',
  'Test 18: Cross-user notification preference mutation blocked by RLS'
);

-- 4.3 Alice cannot read Bob's notification preferences
select is(
  (select count(*) from public.notification_preferences where user_id = '22222222-2222-4222-a222-222222222222'),
  0::bigint,
  'Test 19: Cross-user notification preference read returns 0 rows'
);

-- 4.4 Enabling email_enabled fails closed when D09 is unresolved
select throws_matching(
  $$ insert into public.notification_preferences (user_id, category, in_app_enabled, email_enabled)
     values ('11111111-1111-4111-a111-111111111111', 'missions', true, true) $$,
  'Blocked: policy decision D09',
  'Test 20: Enabling email notifications fails closed when D09 is unresolved'
);

-- ---------------------------------------------------------------------------
-- 5. Personal Profile & Identity Isolation
-- ---------------------------------------------------------------------------

-- 5.1 Alice can update her own display profile
update public.profiles
set display_name = 'Alice W.', bio = 'Software engineering student.'
where id = '11111111-1111-4111-a111-111111111111';

select is(
  (select display_name from public.profiles where id = '11111111-1111-4111-a111-111111111111'),
  'Alice W.',
  'Test 21: User can update own display profile attributes'
);

-- 5.2 Alice cannot update Bob's profile (0 rows updated under RLS)
update public.profiles
set display_name = 'Hacked Bob'
where id = '22222222-2222-4222-a222-222222222222';

-- Switch to Bob to verify Bob's profile is intact
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "22222222-2222-4222-a222-222222222222", "role": "authenticated"}';
select is(
  (select display_name from public.profiles where id = '22222222-2222-4222-a222-222222222222'),
  'Bob',
  'Test 22: Cross-user profile update silently blocked by RLS (Bob remains intact)'
);

-- Switch back to Alice
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "11111111-1111-4111-a111-111111111111", "role": "authenticated"}';

-- 5.3 Institutional identity is read-only for ordinary users (cannot mutate status or subject)
update public.institutional_identities
set status = 'revoked', subject = 'tampered'
where user_id = '11111111-1111-4111-a111-111111111111';

select is(
  (select status from public.institutional_identities where user_id = '11111111-1111-4111-a111-111111111111'),
  'verified'::public.identity_link_status,
  'Test 23: Direct update on institutional_identities blocked (remains verified)'
);

-- 5.4 GitHub account is read-only for ordinary users (cannot mutate status or login)
update public.github_accounts
set status = 'unlinked', login = 'tampered'
where user_id = '11111111-1111-4111-a111-111111111111';

select is(
  (select status from public.github_accounts where user_id = '11111111-1111-4111-a111-111111111111'),
  'active'::public.github_account_status,
  'Test 24: Direct update on github_accounts blocked (remains active)'
);

select * from finish();
rollback;
