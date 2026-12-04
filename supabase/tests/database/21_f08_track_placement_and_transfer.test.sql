-- F08 Integration Test: Track Placement & Transfer Workflow (place_in_track RPC)
-- Verifies authoritative placement, role scoping, separation of duties,
-- cohort isolation, capacity enforcement, Day 49 cutoff rules,
-- pod membership unassignment, and audit logging.

begin;

create extension if not exists pgtap with schema extensions;

select plan(22);

-- ---------------------------------------------------------------------------
-- Setup Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('b0000000-0000-0000-0000-000000000001', 'governance_officer@vedam.test'),
  ('b0000000-0000-0000-0000-000000000002', 'curriculum_lead@vedam.test'),
  ('b0000000-0000-0000-0000-000000000003', 'track_lead_web@vedam.test'),
  ('b0000000-0000-0000-0000-000000000004', 'student_alice@vedam.test'),
  ('b0000000-0000-0000-0000-000000000005', 'student_bob@vedam.test'),
  ('b0000000-0000-0000-0000-000000000006', 'student_charlie@vedam.test'),
  ('b0000000-0000-0000-0000-000000000007', 'unauthorized_student@vedam.test'),
  ('b0000000-0000-0000-0000-000000000008', 'requester_admin@vedam.test'),
  ('b0000000-0000-0000-0000-000000000009', 'approver_admin@vedam.test')
on conflict do nothing;

-- Cohorts
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('b1000000-0000-0000-0000-000000000001', 'COHORT-A', 'Cohort A (Placement)', 997, array[1]::smallint[]),
  ('b1000000-0000-0000-0000-000000000002', 'COHORT-B', 'Cohort B (Different)', 998, array[1]::smallint[])
on conflict do nothing;

-- Track offerings for Cohort A:
-- Track 1: Web & Apps (capacity = 1)
-- Track 2: Python & AI (capacity = 10)
-- Track 3: Systems & DevOps (capacity = 10)
-- Cohort B Track: Web & Apps
insert into public.cohort_tracks (id, cohort_id, track_id, capacity, status) values
  ('b2000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', (select id from public.tracks where code = 'web_apps'), 1, 'open'),
  ('b2000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', (select id from public.tracks where code = 'python_ai'), 10, 'open'),
  ('b2000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000001', (select id from public.tracks where code = 'systems_devops'), 10, 'closed'),
  ('b2000000-0000-0000-0000-000000000004', 'b1000000-0000-0000-0000-000000000002', (select id from public.tracks where code = 'web_apps'), 10, 'open')
on conflict do nothing;

-- Role grants
-- Staff 1: Governance global
-- Staff 2: Curriculum Lead for Cohort A
-- Staff 3: Track Lead for Web offering in Cohort A
insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values
  ('b4000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'governance', 'global', null, 'Gov Lead', 'b0000000-0000-0000-0000-000000000008', 'active', 'b0000000-0000-0000-0000-000000000009', now()),
  ('b4000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'curriculum_lead', 'cohort', 'b1000000-0000-0000-0000-000000000001', 'Cohort A Lead', 'b0000000-0000-0000-0000-000000000008', 'active', 'b0000000-0000-0000-0000-000000000009', now()),
  ('b4000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000003', 'track_lead', 'cohort_track', 'b2000000-0000-0000-0000-000000000001', 'Web Lead', 'b0000000-0000-0000-0000-000000000008', 'active', 'b0000000-0000-0000-0000-000000000009', now()),
  ('b4000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000008', 'platform_admin', 'global', null, 'Platform Admin', 'b0000000-0000-0000-0000-000000000001', 'active', 'b0000000-0000-0000-0000-000000000009', now())
on conflict do nothing;

-- Resolve D07 in this test transaction for application consent
insert into public.policies (id, key, title) values
  ('b0500000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'b0600000-0000-0000-0000-000000000001',
  'b0500000-0000-0000-0000-000000000001',
  1,
  'approved',
  'b0000000-0000-0000-0000-000000000008',
  'b0000000-0000-0000-0000-000000000009',
  now(),
  now()
) on conflict do nothing;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = (
      select pv.id
      from public.policy_versions pv
      join public.policies p on p.id = pv.policy_id
      where p.key = 'consent' and pv.status = 'approved'
      limit 1
    ),
    resolved_by = 'b0000000-0000-0000-0000-000000000001',
    resolved_at = now(),
    resolution_notes = 'Test fixture resolution'
where code = 'D07';

-- Applications and Memberships
insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at
) values
  ('b5000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000004', 'b1000000-0000-0000-0000-000000000001', 1, 'accepted', (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1), now(), 'b0000000-0000-0000-0000-000000000001', now()),
  ('b5000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000005', 'b1000000-0000-0000-0000-000000000001', 1, 'accepted', (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1), now(), 'b0000000-0000-0000-0000-000000000001', now()),
  ('b5000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000006', 'b1000000-0000-0000-0000-000000000001', 1, 'accepted', (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1), now(), 'b0000000-0000-0000-0000-000000000001', now()),
  ('b5000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000001', 1, 'accepted', (select pv.id from public.policy_versions pv join public.policies p on p.id = pv.policy_id where p.key = 'consent' and pv.status = 'approved' limit 1), now(), 'b0000000-0000-0000-0000-000000000001', now())
on conflict do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('b6000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000004', 'b5000000-0000-0000-0000-000000000001', 1, 'active'),
  ('b6000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000005', 'b5000000-0000-0000-0000-000000000002', 1, 'active'),
  ('b6000000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000006', 'b5000000-0000-0000-0000-000000000003', 1, 'paused'),
  ('b6000000-0000-0000-0000-000000000004', 'b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000003', 'b5000000-0000-0000-0000-000000000004', 1, 'active')
on conflict do nothing;

-- Pod fixture in Track 1 (Web)
insert into public.pods (id, cohort_id, cohort_track_id, name, capacity, status) values
  ('b7000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'Web Pod Alpha', 10, 'active')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- TEST 1: Unauthorized user cannot place a student (RLS / Role Guard)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000007';

select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000001',
    'Unauthorized placement attempt'
  ) $$,
  '42501',
  null,
  'Test 1: Unauthorized user cannot place students into a track'
);

-- ---------------------------------------------------------------------------
-- TEST 2: Separation of duties: staff member cannot place themselves
-- ---------------------------------------------------------------------------
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000003';

select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000004', -- Membership belonging to Staff 3
    'b2000000-0000-0000-0000-000000000001',
    'Self-placement attempt'
  ) $$,
  '42501',
  'Separation of duties: staff members cannot place themselves into a track',
  'Test 2: Staff member cannot self-place into a track'
);

-- ---------------------------------------------------------------------------
-- TEST 3: Track lead cannot place into a different track offering (Track Scope Isolation)
-- ---------------------------------------------------------------------------
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000003'; -- Track lead for Web

select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000002', -- Python track offering
    'Attempt by Web lead to place into Python'
  ) $$,
  '42501',
  null,
  'Test 3: Track lead is scoped to their assigned track offering only'
);

-- ---------------------------------------------------------------------------
-- TEST 4: Cross-cohort placement rejected (Cohort Boundary Isolation)
-- ---------------------------------------------------------------------------
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000002'; -- Curriculum lead for Cohort A

select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001', -- Cohort A member
    'b2000000-0000-0000-0000-000000000004', -- Cohort B track offering
    'Cross-cohort placement'
  ) $$,
  'P0001',
  'The track offering belongs to a different cohort',
  'Test 4: Cross-cohort placement is rejected'
);

-- ---------------------------------------------------------------------------
-- TEST 5: Inactive member cannot be placed
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000003', -- Paused member Charlie
    'b2000000-0000-0000-0000-000000000001',
    'Placing paused student'
  ) $$,
  'P0001',
  'Only active members can be placed',
  'Test 5: Inactive (paused/withdrawn) members cannot be placed'
);

-- ---------------------------------------------------------------------------
-- TEST 6: Placing into a non-open track offering is rejected
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000003', -- Closed track offering
    'Placing into closed track'
  ) $$,
  'P0001',
  'Track offering is closed; choose an alternative or bridge plan',
  'Test 6: Placing into a closed track is rejected with alternative guidance'
);

-- ---------------------------------------------------------------------------
-- TEST 7: Decision reason is required and validated
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000001',
    '   ' -- Empty / whitespace reason
  ) $$,
  'P0001',
  'A valid placement decision reason between 1 and 2000 characters is required',
  'Test 7: Empty or whitespace decision reason is rejected'
);

-- ---------------------------------------------------------------------------
-- TEST 8: Authorized track lead places Alice into Web track offering
-- ---------------------------------------------------------------------------
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000003'; -- Web lead

select lives_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000001',
    'Completed station trials 1 and 2 with strong Web score',
    'Accelerated pathway, verified HTML/CSS/JS trials'
  ) $$,
  'Test 8: Authorized track lead places Alice into Web track offering'
);

-- Verify placement row exists with active status
select is(
  (select count(*)::integer from public.track_placements where membership_id = 'b6000000-0000-0000-0000-000000000001' and status = 'active'),
  1,
  'Test 9: Alice now has exactly one active placement in track_placements'
);

-- ---------------------------------------------------------------------------
-- TEST 10: Idempotency / Duplicate Placement in same track is rejected
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000001',
    'Duplicate placement attempt'
  ) $$,
  'P0001',
  'Member is already placed in this track',
  'Test 10: Duplicate placement attempt in current track is rejected'
);

-- ---------------------------------------------------------------------------
-- TEST 11: Capacity Boundary: Track 1 has capacity = 1 and is now FULL
-- ---------------------------------------------------------------------------
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000002'; -- Curriculum lead

select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000002', -- Bob
    'b2000000-0000-0000-0000-000000000001', -- Full Web track (1/1)
    'Placing Bob in full track'
  ) $$,
  'P0001',
  'Track offering is full; choose an alternative or bridge plan',
  'Test 11: Placement into a full track offering is atomically blocked'
);

-- ---------------------------------------------------------------------------
-- TEST 12: Assign Alice to a Pod in Web Track before transfer
-- ---------------------------------------------------------------------------
reset role;

insert into public.pod_memberships (
  id, pod_id, membership_id, cohort_id, assignment_reason, assigned_by, status
) values (
  'b8000000-0000-0000-0000-000000000001',
  'b7000000-0000-0000-0000-000000000001',
  'b6000000-0000-0000-0000-000000000001',
  'b1000000-0000-0000-0000-000000000001',
  'Initial pod assignment',
  'b0000000-0000-0000-0000-000000000002',
  'active'
);

-- ---------------------------------------------------------------------------
-- TEST 13: Transfer Alice from Web to Python track (Inside transfer window)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000002'; -- Curriculum lead

select lives_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000002', -- Python track offering
    'Supported transfer: learner requested AI focus; bridge plan approved',
    'Completed bridge Python exercises'
  ) $$,
  'Test 13: Transfer from Web to Python track succeeds'
);

-- ---------------------------------------------------------------------------
-- TEST 14: Transfer history is preserved (Old row ended, new row active)
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::integer from public.track_placements where membership_id = 'b6000000-0000-0000-0000-000000000001' and status = 'ended'),
  1,
  'Test 14: Previous placement record is marked as ended with end_reason preserved'
);

-- ---------------------------------------------------------------------------
-- TEST 15: Downstream Pod Signal: Previous pod membership is ended upon transfer
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::integer from public.pod_memberships where membership_id = 'b6000000-0000-0000-0000-000000000001' and status = 'ended'),
  1,
  'Test 15: Downstream pod membership is ended upon track transfer so member can be re-assigned in new track'
);

-- ---------------------------------------------------------------------------
-- TEST 16: Day 49 Cutoff: Past Day 49, Curriculum Lead is rejected
-- ---------------------------------------------------------------------------
reset role;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = (
      select pv.id
      from public.policy_versions pv
      join public.policies p on p.id = pv.policy_id
      where p.key = 'consent' and pv.status = 'approved'
      limit 1
    ),
    resolved_by = 'b0000000-0000-0000-0000-000000000001',
    resolved_at = now(),
    resolution_notes = 'Test fixture resolution'
where code = 'D03';

insert into public.cohort_calendar_versions (
  id, cohort_id, version_number, status, start_date, timezone, drafted_by, approved_by, approved_at, change_reason
) values (
  'b9000000-0000-0000-0000-000000000001',
  'b1000000-0000-0000-0000-000000000001',
  1,
  'approved',
  current_date - 55,
  'Asia/Kolkata',
  'b0000000-0000-0000-0000-000000000008',
  'b0000000-0000-0000-0000-000000000009',
  now(),
  'Approved calendar for testing day 49 cutoff'
);

-- Bob is in Track 2 (Python). Past Day 49, Curriculum Lead attempts transfer to Track 1 (Web, now has room).
set local role authenticated;
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000002'; -- Curriculum Lead

select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001', -- Alice (currently in Python)
    'b2000000-0000-0000-0000-000000000001', -- Target Web (Alice left, so capacity is available)
    'Late transfer attempt by curriculum lead after day 49'
  ) $$,
  'P0001',
  'The supported transfer window closed on day 49; governance approval is required',
  'Test 16: Past Day 49, regular track transfer without governance approval is rejected'
);

-- ---------------------------------------------------------------------------
-- TEST 17: Governance override allows late transfer after Day 49
-- ---------------------------------------------------------------------------
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000001'; -- Governance officer

select lives_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001',
    'b2000000-0000-0000-0000-000000000001',
    'Late transfer authorized by governance officer under exception policy'
  ) $$,
  'Test 17: Governance officer successfully authorizes late transfer after Day 49'
);

-- ---------------------------------------------------------------------------
-- TEST 18: Transfer into a full track offering is atomically blocked
-- ---------------------------------------------------------------------------
-- Alice is now back in Web (capacity 1/1). Place Bob in Python first.
reset role;
insert into public.track_placements (membership_id, cohort_id, cohort_track_id, decision_reason, decided_by)
values ('b6000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000002', 'Bob initial placement', 'b0000000-0000-0000-0000-000000000001');

set local role authenticated;
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000001'; -- Governance officer

select throws_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000002', -- Bob (in Python)
    'b2000000-0000-0000-0000-000000000001', -- Target Web (full, occupied by Alice)
    'Transfer Bob to full Web track'
  ) $$,
  'P0001',
  'Track offering is full; choose an alternative or bridge plan',
  'Test 18: Destination capacity check prevents transfer into full track offering'
);

-- ---------------------------------------------------------------------------
-- TEST 19: Failed transfer preserves student current active placement intact
-- ---------------------------------------------------------------------------
select is(
  (select cohort_track_id from public.track_placements where membership_id = 'b6000000-0000-0000-0000-000000000002' and status = 'active'),
  'b2000000-0000-0000-0000-000000000002'::uuid,
  'Test 19: Bob active placement remains in Python after rejected transfer'
);

-- ---------------------------------------------------------------------------
-- TEST 20: Platform Admin can place student into track
-- ---------------------------------------------------------------------------
reset role;
update public.cohort_memberships set status = 'active' where id = 'b6000000-0000-0000-0000-000000000003';

set local role authenticated;
set local "request.jwt.claim.sub" to 'b0000000-0000-0000-0000-000000000008'; -- platform_admin

select lives_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000003', -- Charlie
    'b2000000-0000-0000-0000-000000000002', -- Python track
    'Platform admin authoritative placement decision'
  ) $$,
  'Test 20: Platform admin can place student into track'
);

-- ---------------------------------------------------------------------------
-- TEST 21: Platform Admin can authorize late transfer after Day 49
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.place_in_track(
    'b6000000-0000-0000-0000-000000000001', -- Alice (in Web)
    'b2000000-0000-0000-0000-000000000002', -- Back to Python
    'Platform admin authorized late transfer override'
  ) $$,
  'Test 21: Platform admin successfully authorizes late transfer after Day 49'
);

-- ---------------------------------------------------------------------------
-- TEST 22: Multiple sequential transfers preserve complete historical chain
-- ---------------------------------------------------------------------------
reset role;

select is(
  (select count(*)::integer from public.track_placements where membership_id = 'b6000000-0000-0000-0000-000000000001' and status = 'ended'),
  3,
  'Test 22: Alice has exactly 3 ended placement records preserving complete history across multiple transfers'
);

-- ---------------------------------------------------------------------------
-- TEST 23: Audit log recorded for all assignments and transfers
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::integer from public.audit_events where action in ('placement.track.assigned', 'placement.track.transferred')),
  5,
  'Test 23: Audit trail contains all 5 placement.track.assigned and placement.track.transferred events'
);

rollback;
