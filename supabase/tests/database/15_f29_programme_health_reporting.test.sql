-- F29 Programme Health Reporting: Aggregation RPC, scoped authorization, and privacy boundary tests.
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'curriculum@test.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'tracklead@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student@test.local')
on conflict (id) do nothing;

insert into public.profiles (id, full_name, display_name) values
  ('00000000-0000-0000-0000-0000000000a1', 'Governance User', 'Gov'),
  ('00000000-0000-0000-0000-0000000000a2', 'Admin User', 'Admin'),
  ('00000000-0000-0000-0000-0000000000a3', 'Curriculum Lead', 'Curriculum'),
  ('00000000-0000-0000-0000-0000000000a4', 'Track Lead', 'TrackLead'),
  ('00000000-0000-0000-0000-0000000000b1', 'Student User', 'Student')
on conflict (id) do nothing;

-- Cohort 1 & Cohort 2
insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years) values
  ('c0000000-0000-0000-0000-000000000001', 'C01', 'Cohort Alpha', 1, 'active', array[1, 2]::smallint[]),
  ('c0000000-0000-0000-0000-000000000002', 'C02', 'Cohort Beta', 2, 'active', array[1]::smallint[])
on conflict (id) do nothing;

-- Tracks
insert into public.tracks (id, code, name) values
  ('d0000000-0000-0000-0000-000000000001', 'backend', 'Backend Engineering'),
  ('d0000000-0000-0000-0000-000000000002', 'frontend', 'Frontend Engineering')
on conflict (id) do nothing;

-- Cohort Tracks
insert into public.cohort_tracks (id, cohort_id, track_id, capacity) values
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 30),
  ('c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 30)
on conflict (id) do nothing;

-- Role grants
insert into public.role_grants (id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
  -- Governance Global
  ('00000000-0000-0000-0000-000000000101', '00000000-0000-0000-0000-0000000000a1', 'governance', 'global', null, 'bootstrap',
   '00000000-0000-0000-0000-0000000000a2', 'active', '00000000-0000-0000-0000-0000000000a3', now()),
  -- Platform Admin Global
  ('00000000-0000-0000-0000-000000000102', '00000000-0000-0000-0000-0000000000a2', 'platform_admin', 'global', null, 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a3', now()),
  -- Curriculum Lead (Cohort Alpha only)
  ('00000000-0000-0000-0000-000000000103', '00000000-0000-0000-0000-0000000000a3', 'curriculum_lead', 'cohort', 'c0000000-0000-0000-0000-000000000001', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  -- Track Lead (Cohort Alpha, Backend track)
  ('00000000-0000-0000-0000-000000000104', '00000000-0000-0000-0000-0000000000a4', 'track_lead', 'cohort_track', 'c1000000-0000-0000-0000-000000000001', 'bootstrap',
   '00000000-0000-0000-0000-0000000000a1', 'active', '00000000-0000-0000-0000-0000000000a2', now())
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Section 1: Unauthenticated Caller Fail-Closed
-- ---------------------------------------------------------------------------

set local role anon;

select throws_ok(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid) $$,
  '42501', null,
  'Test 1a: Anonymous caller is forbidden by execution grant on get_programme_health_reporting_data'
);

-- ---------------------------------------------------------------------------
-- Section 2: Student Participant Unauthorized Fail-Closed
-- ---------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_matching(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Unauthorized: Caller does not hold programme reporting authority',
  'Test 2a: Student caller without staff roles fails authorization check'
);

-- ---------------------------------------------------------------------------
-- Section 3: Scoped Curriculum Lead Scoping & Isolation
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a3", "role": "authenticated"}';

select lives_ok(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Test 3a: Scoped Curriculum Lead can query reporting data for assigned cohort'
);

select throws_matching(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000002'::uuid) $$,
  'Unauthorized: Caller does not hold programme reporting authority',
  'Test 3b: Scoped Curriculum Lead is DENIED querying reporting data for unassigned cohort'
);

-- ---------------------------------------------------------------------------
-- Section 4: Scoped Track Lead Scoping & Isolation
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

select lives_ok(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid, 'd0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Test 4a: Scoped Track Lead can query reporting data for assigned cohort and track'
);

select throws_matching(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid, 'd0000000-0000-0000-0000-000000000002'::uuid) $$,
  'Unauthorized: Caller does not hold programme reporting authority',
  'Test 4b: Scoped Track Lead is DENIED querying reporting data for foreign track'
);

-- ---------------------------------------------------------------------------
-- Section 5: Global Staff (Platform Admin & Governance)
-- ---------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a2", "role": "authenticated"}';

select lives_ok(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid) $$,
  'Test 5a: Platform Admin can query reporting data for Cohort Alpha'
);

select lives_ok(
  $$ select public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000002'::uuid) $$,
  'Test 5b: Platform Admin can query reporting data for Cohort Beta'
);

-- ---------------------------------------------------------------------------
-- Section 6: Return Payload JSON Contract
-- ---------------------------------------------------------------------------

select is(
  jsonb_typeof(public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)),
  'object',
  'Test 6a: Return type is a valid JSONB object'
);

select ok(
  public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid) ? 'track_placements' and
  public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid) ? 'contribution_queue' and
  public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid) ? 'mentor_load',
  'Test 6b: Return payload contains expected contract keys (track_placements, contribution_queue, mentor_load)'
);

select is(
  jsonb_typeof(public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)->'track_placements'),
  'array',
  'Test 6c: track_placements is a JSON array'
);

select ok(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)->'mentor_load') ? 'active_mentors_count' and
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)->'mentor_load') ? 'workload_distribution',
  'Test 6d: mentor_load contains active_mentors_count and workload_distribution'
);

-- ---------------------------------------------------------------------------
-- Section 7: Genuine Zero & Nullable Semantics (Unsuppressed / No Calendar)
-- ---------------------------------------------------------------------------

select is(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)->>'programme_day'),
  null,
  'Test 7a: Cohort with no calendar returns NULL programme_day (not fabricated zero)'
);

select is(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)->'contribution_queue'->>'pending_count')::int,
  0,
  'Test 7b: Genuine zero contribution claims returns 0 pending_count'
);

select is(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)->'mentor_load'->>'active_mentors_count')::int,
  0,
  'Test 7c: Genuine zero mentors returns 0 active_mentors_count'
);

select is(
  jsonb_typeof(public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000001'::uuid)->'mentor_load'->'workload_distribution'),
  'array',
  'Test 7d: Genuine zero mentors returns empty array [] (not null)'
);

-- ---------------------------------------------------------------------------
-- Section 8: Small Group Database-Level Privacy Suppression Semantics
-- ---------------------------------------------------------------------------

-- Insert 3 active students into Cohort Beta to trigger small-group suppression (< 5)
reset role;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 's1@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 's2@test.local'),
  ('00000000-0000-0000-0000-0000000000c3', 's3@test.local')
on conflict (id) do nothing;

insert into public.profiles (id, full_name, display_name) values
  ('00000000-0000-0000-0000-0000000000c1', 'Student 1', 'S1'),
  ('00000000-0000-0000-0000-0000000000c2', 'Student 2', 'S2'),
  ('00000000-0000-0000-0000-0000000000c3', 'Student 3', 'S3')
on conflict (id) do nothing;

insert into public.applications (id, applicant_id, cohort_id, academic_year, status) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1', 'c0000000-0000-0000-0000-000000000002', 1, 'draft'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c2', 'c0000000-0000-0000-0000-000000000002', 1, 'draft'),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000c3', 'c0000000-0000-0000-0000-000000000002', 1, 'draft')
on conflict (id) do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('00000000-0000-0000-0000-0000000000d1', 'c0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000e1', 1, 'active'),
  ('00000000-0000-0000-0000-0000000000d2', 'c0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000e2', 1, 'active'),
  ('00000000-0000-0000-0000-0000000000d3', 'c0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000e3', 1, 'active')
on conflict (id) do nothing;

set local role authenticated;

select is(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000002'::uuid)->'mentor_load'->>'workload_distribution'),
  null,
  'Test 8a: Small-group (< 5) suppresses workload_distribution to NULL (not empty array)'
);

select is(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000002'::uuid)->'mentor_load'->>'unassigned_learners_count'),
  null,
  'Test 8b: Small-group (< 5) suppresses unassigned_learners_count to NULL'
);

select is(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000002'::uuid)->'contribution_queue'->>'submitted_count'),
  null,
  'Test 8c: Small-group (< 5) suppresses contribution_queue submitted_count to NULL'
);

select is(
  (public.get_programme_health_reporting_data('c0000000-0000-0000-0000-000000000002'::uuid)->>'is_small_group_suppressed')::boolean,
  true,
  'Test 8d: is_small_group_suppressed is true for small group'
);

select * from finish();
rollback;
