begin;
select plan(15);

-- ---------------------------------------------------------------------------
-- Setup Fixtures
-- ---------------------------------------------------------------------------

-- Setup test users
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov_global@vedam.org'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov_cohort1@vedam.org'),
  ('00000000-0000-0000-0000-0000000000a3', 'gov_cohort2@vedam.org'),
  ('00000000-0000-0000-0000-0000000000b1', 'student_test@vedam.org'),
  ('00000000-0000-0000-0000-0000000000c1', 'mentor_test@vedam.org');

-- Setup profiles
insert into public.profiles (id, full_name, display_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Global Auditor', 'GlobalAuditor'),
  ('00000000-0000-0000-0000-0000000000a2', 'Cohort 1 Auditor', 'C1Auditor'),
  ('00000000-0000-0000-0000-0000000000a3', 'Cohort 2 Auditor', 'C2Auditor'),
  ('00000000-0000-0000-0000-0000000000b1', 'Student User', 'StudentUser'),
  ('00000000-0000-0000-0000-0000000000c1', 'Mentor User', 'MentorUser')
on conflict (id) do nothing;

-- Setup test cohorts
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, planned_days, planned_sessions)
values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort One', 1, array[1]::smallint[], 180, 26),
  ('20000000-0000-0000-0000-000000000002', 'C02', 'Cohort Two', 2, array[1]::smallint[], 180, 26);

-- Setup role grants
-- a1: global governance
insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'governance', 'global', null, 'Global governance auditor',
   '00000000-0000-0000-0000-0000000000a2', 'active', '00000000-0000-0000-0000-0000000000a3', now()),
-- a2: cohort 1 governance
  ('00000000-0000-0000-0000-0000000000a2', 'governance', 'cohort', '20000000-0000-0000-0000-000000000001', 'Cohort 1 auditor',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a3', now());

-- Setup audit events
-- Event 1: Cohort 1 event
select private.record_audit(
  'cohort.configured', 'cohorts', '20000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001', 'Initial cohort configuration', null,
  '{"configured_by": "admin"}'::jsonb
);

-- Event 2: Cohort 2 event
select private.record_audit(
  'cohort.configured', 'cohorts', '20000000-0000-0000-0000-000000000002',
  '20000000-0000-0000-0000-000000000002', 'Cohort 2 launch configuration', null,
  '{"configured_by": "admin"}'::jsonb
);

-- Event 3: Global policy event (cohort_id is null)
select private.record_audit(
  'policy.approved', 'policy_versions', '30000000-0000-0000-0000-000000000001',
  null, 'Approved baseline governance policy', null,
  '{"version": 1}'::jsonb
);

-- ---------------------------------------------------------------------------
-- Test 1: Append-Only: Updating audit_events is strictly forbidden by trigger
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ update public.audit_events set reason = 'Tampered reason' where id = (select id from public.audit_events limit 1) $$,
  'P0001', null,
  'Test 1: Direct UPDATE on audit_events is strictly blocked by forbid_change trigger'
);

-- ---------------------------------------------------------------------------
-- Test 2: Append-Only: Deleting audit_events is strictly forbidden by trigger
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ delete from public.audit_events where id = (select id from public.audit_events limit 1) $$,
  'P0001', null,
  'Test 2: Direct DELETE on audit_events is strictly blocked by forbid_change trigger'
);

-- ---------------------------------------------------------------------------
-- Test 3: Client Direct Insert is blocked (no insert policy for authenticated)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select throws_ok(
  $$ insert into public.audit_events (action, entity_table) values ('fake.action', 'cohorts') $$,
  '42501', null,
  'Test 3: Direct INSERT into audit_events by clients is blocked by RLS'
);

-- ---------------------------------------------------------------------------
-- Test 4: Anonymous caller cannot read audit_events (permission denied)
-- ---------------------------------------------------------------------------
set local role anon;

select throws_ok(
  $$ select count(*)::integer from public.audit_events $$,
  '42501', null,
  'Test 4: Anonymous caller is denied SELECT on audit_events (42501)'
);

-- ---------------------------------------------------------------------------
-- Test 5: Unauthorized student cannot read audit_events
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select is(
  (select count(*)::integer from public.audit_events),
  0,
  'Test 5: Unauthorized student reads 0 rows from audit_events under RLS'
);

-- ---------------------------------------------------------------------------
-- Test 6: Unauthorized mentor cannot read audit_events
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';

select is(
  (select count(*)::integer from public.audit_events),
  0,
  'Test 6: Unauthorized mentor reads 0 rows from audit_events under RLS'
);

-- ---------------------------------------------------------------------------
-- Test 7: Global Governance Auditor can read all audit events
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select is(
  (select count(*)::integer >= 3 from public.audit_events),
  true,
  'Test 7: Global Governance auditor reads all audit events including global and cohort events'
);

-- ---------------------------------------------------------------------------
-- Test 8: Cohort-Scoped Governance Auditor sees only their cohort scope
-- ---------------------------------------------------------------------------
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select is(
  (select count(*)::integer from public.audit_events where cohort_id = '20000000-0000-0000-0000-000000000002'),
  0,
  'Test 8: Cohort 1 auditor CANNOT see Cohort 2 audit events (Cohort Isolation)'
);

select is(
  (select count(*)::integer from public.audit_events where cohort_id = '20000000-0000-0000-0000-000000000001' and action = 'cohort.configured'),
  1,
  'Test 9: Cohort 1 auditor CAN see Cohort 1 audit events'
);

-- ---------------------------------------------------------------------------
-- Test 10: Role Grant lifecycle emits audit event via trigger
-- ---------------------------------------------------------------------------
reset role;

insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status)
values ('00000000-0000-0000-0000-0000000000c1', 'mentor', 'global', 'Audit trigger test grant',
        '00000000-0000-0000-0000-0000000000a1', 'pending_approval');

select is(
  (select count(*)::integer >= 1 from public.audit_events where entity_table = 'role_grants' and action = 'role_grants.insert'),
  true,
  'Test 10: Role grant creation automatically triggers role_grants.insert audit event'
);

-- ---------------------------------------------------------------------------
-- Test 11: Audit events record DB-authentic timestamps and actor
-- ---------------------------------------------------------------------------
select is(
  (select (occurred_at <= now() and occurred_at >= (now() - interval '1 minute'))
   from public.audit_events where entity_table = 'role_grants' limit 1),
  true,
  'Test 11: Audit events record accurate DB transaction timestamps'
);

-- ---------------------------------------------------------------------------
-- Test 12 & 13: Invariant: Financial Wallets and Ledgers are immutable and append-only
-- ---------------------------------------------------------------------------
insert into public.wallets (id, user_id)
values ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1');

select throws_ok(
  $$ update public.wallets set created_at = now() where id = '50000000-0000-0000-0000-000000000001' $$,
  'P0001', null,
  'Test 12: INVARIANT: Wallets are immutable; updates are strictly forbidden by trigger'
);

select throws_ok(
  $$ delete from public.wallets where id = '50000000-0000-0000-0000-000000000001' $$,
  'P0001', null,
  'Test 13: INVARIANT: Wallets are immutable; deletes are strictly forbidden by trigger'
);

-- ---------------------------------------------------------------------------
-- Test 14: Deterministic ordering: composite index supports order by occurred_at desc, id desc
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select id, occurred_at from public.audit_events order by occurred_at desc, id desc limit 10 $$,
  'Test 14: Query with deterministic ordering (occurred_at desc, id desc) executes cleanly'
);

-- ---------------------------------------------------------------------------
-- Test 15: Metadata does not contain forbidden keys
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::integer from public.audit_events where metadata ? 'password' or metadata ? 'secret' or metadata ? 'token'),
  0,
  'Test 15: Invariant: Audit metadata contains no secret or credential fields'
);

select * from finish();
rollback;
