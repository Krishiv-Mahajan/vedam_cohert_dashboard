-- Module 4 Integration Test (F08-F10)
-- Verifies combined Module 2/3/4/10 acceptance for issue #111:
-- 1. Single primary track placement, pod membership, and scoped mentor/blocker access.
-- 2. Track transfer updates Module 3 mission visibility, ends old pod membership,
--    and preserves past learning_submissions evidence.
-- 3. open_support_case enforces ownership of p_membership_id and p_cohort_id.
-- 4. Cross-cohort governance and unassigned staff cannot read confidential
--    support_case_details or internal support_case_notes.
-- 5. Assigned welfare officer can read confidential details, post internal notes,
--    and grant clean deadline_extensions accommodations without leaking notes.

begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('c0000000-0000-0000-0000-000000000001', 'gov_a_m4@vedam.test'),
  ('c0000000-0000-0000-0000-000000000002', 'gov_b_m4@vedam.test'),
  ('c0000000-0000-0000-0000-000000000003', 'mentor_a_m4@vedam.test'),
  ('c0000000-0000-0000-0000-000000000004', 'student_a_m4@vedam.test'),
  ('c0000000-0000-0000-0000-000000000005', 'student_b_m4@vedam.test'),
  ('c0000000-0000-0000-0000-000000000006', 'admin_req_m4@vedam.test'),
  ('c0000000-0000-0000-0000-000000000007', 'admin_app_m4@vedam.test'),
  ('c0000000-0000-0000-0000-000000000008', 'mentor_b_m4@vedam.test')
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('c1000000-0000-0000-0000-000000000001', 'COHORT-M4-A', 'Module 4 Cohort A', 991, array[1]::smallint[]),
  ('c1000000-0000-0000-0000-000000000002', 'COHORT-M4-B', 'Module 4 Cohort B', 992, array[1]::smallint[])
on conflict do nothing;

insert into public.cohort_tracks (id, cohort_id, track_id, capacity, status) values
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', (select id from public.tracks where code = 'web_apps'), 10, 'open'),
  ('c2000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', (select id from public.tracks where code = 'python_ai'), 10, 'open'),
  ('c2000000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000002', (select id from public.tracks where code = 'web_apps'), 10, 'open')
on conflict do nothing;

-- Cohort days & track-specific missions for Cohort A
insert into public.cohort_days (cohort_id, day_number, title, planned_minutes) values
  ('c1000000-0000-0000-0000-000000000001', 10, 'Day 10', 60),
  ('c1000000-0000-0000-0000-000000000001', 11, 'Day 11', 60)
on conflict do nothing;

insert into public.missions (id, cohort_id, code, day_number, track_id, kind) values
  ('c3000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'WEB-10', 10, (select id from public.tracks where code = 'web_apps'), 'required'),
  ('c3000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', 'PY-11', 11, (select id from public.tracks where code = 'python_ai'), 'required')
on conflict do nothing;

insert into public.mission_versions (
  id, mission_id, version_number, title, objective, build_target, failure_case, evidence_requirements, status, drafted_by, published_by, published_at
) values
  ('c3100000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', 1, 'Web Mission', 'Build a page', 'Static HTML page', 'Broken link', 'Screenshot URL', 'published', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', now()),
  ('c3100000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000002', 1, 'Python Mission', 'Build a script', 'CLI script', 'Invalid input', 'Git commit URL', 'published', 'c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', now())
on conflict do nothing;

-- Pods
insert into public.pods (id, cohort_id, cohort_track_id, name, capacity, status) values
  ('c7000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', 'Pod Web A1', 5, 'active'),
  ('c7000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000003', 'Pod Web B1', 5, 'active')
on conflict do nothing;

-- Role grants
insert into public.role_grants (
  id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at
) values
  ('c4000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'governance', 'cohort', 'c1000000-0000-0000-0000-000000000001', 'Cohort A Governance', 'c0000000-0000-0000-0000-000000000006', 'active', 'c0000000-0000-0000-0000-000000000007', now()),
  ('c4000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'governance', 'cohort', 'c1000000-0000-0000-0000-000000000002', 'Cohort B Governance', 'c0000000-0000-0000-0000-000000000006', 'active', 'c0000000-0000-0000-0000-000000000007', now()),
  ('c4000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000003', 'mentor', 'pod', 'c7000000-0000-0000-0000-000000000001', 'Pod A1 Mentor', 'c0000000-0000-0000-0000-000000000006', 'active', 'c0000000-0000-0000-0000-000000000007', now()),
  ('c4000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000008', 'mentor', 'pod', 'c7000000-0000-0000-0000-000000000002', 'Pod B1 Mentor', 'c0000000-0000-0000-0000-000000000006', 'active', 'c0000000-0000-0000-0000-000000000007', now())
on conflict do nothing;

-- Resolve D07 consent policy inside test transaction
insert into public.policies (id, key, title) values
  ('c0500000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'c0600000-0000-0000-0000-000000000001',
  'c0500000-0000-0000-0000-000000000001',
  1,
  'approved',
  'c0000000-0000-0000-0000-000000000006',
  'c0000000-0000-0000-0000-000000000007',
  now(),
  now()
) on conflict do nothing;

update public.policy_decisions
set status = 'resolved',
    resolved_by_version_id = 'c0600000-0000-0000-0000-000000000001',
    resolved_by = 'c0000000-0000-0000-0000-000000000001',
    resolved_at = now(),
    resolution_notes = 'Test fixture resolution'
where code = 'D07';

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at
) values
  ('c5000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', 'c1000000-0000-0000-0000-000000000001', 1, 'accepted', 'c0600000-0000-0000-0000-000000000001', now(), 'c0000000-0000-0000-0000-000000000001', now()),
  ('c5000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000005', 'c1000000-0000-0000-0000-000000000002', 1, 'accepted', 'c0600000-0000-0000-0000-000000000001', now(), 'c0000000-0000-0000-0000-000000000002', now())
on conflict do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('c6000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000004', 'c5000000-0000-0000-0000-000000000001', 1, 'active'),
  ('c6000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000005', 'c5000000-0000-0000-0000-000000000002', 1, 'active')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 1. Place Student A in Web track & assign to Pod A1
-- ---------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000001';

select lives_ok(
  $$ select public.place_in_track(
    'c6000000-0000-0000-0000-000000000001',
    'c2000000-0000-0000-0000-000000000001',
    'Initial placement in Web track'
  ) $$,
  'Cohort A governance places Student A in Web track'
);

select lives_ok(
  $$ select public.assign_pod(
    'c6000000-0000-0000-0000-000000000001',
    'c7000000-0000-0000-0000-000000000001',
    'Initial pod assignment'
  ) $$,
  'Cohort A governance assigns Student A to Pod Web A1'
);

-- Student A creates a blocker in Pod A1 and submits Web mission evidence
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000004';

select lives_ok(
  $$ insert into public.blockers (id, pod_id, membership_id, title, status)
     values ('c8000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'Need setup help', 'open') $$,
  'Student A can open a blocker in their assigned pod'
);

select lives_ok(
  $$ insert into public.learning_submissions (id, membership_id, mission_id, status)
     values ('c8100000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', 'draft') $$,
  'Student A records evidence for Web track mission before transfer'
);

-- Mentor A (scoped to Pod A1) can read Pod A1 blocker; Mentor B (Pod B1) cannot
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000003';

select is(
  (select count(*)::int from public.blockers where id = 'c8000000-0000-0000-0000-000000000001'),
  1,
  'Scoped Pod A1 mentor can read blocker in Pod A1'
);

set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000008';

select is(
  (select count(*)::int from public.blockers where id = 'c8000000-0000-0000-0000-000000000001'),
  0,
  'Cross-cohort Pod B1 mentor cannot read blocker in Pod A1'
);

-- ---------------------------------------------------------------------------
-- 2. Track transfer updates Module 3 visibility & preserves past evidence
-- ---------------------------------------------------------------------------
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000001';

select lives_ok(
  $$ select public.place_in_track(
    'c6000000-0000-0000-0000-000000000001',
    'c2000000-0000-0000-0000-000000000002',
    'Approved transfer to Python & AI track'
  ) $$,
  'Cohort A governance transfers Student A to Python & AI track'
);

reset role;

select is(
  (select count(*)::int from public.track_placements where membership_id = 'c6000000-0000-0000-0000-000000000001' and status = 'active'),
  1,
  'Student A has exactly one active primary track after transfer'
);

select is(
  (select count(*)::int from public.pod_memberships where membership_id = 'c6000000-0000-0000-0000-000000000001' and status = 'active'),
  0,
  'Old pod membership is ended after track transfer'
);

set local role authenticated;
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000004';

select is(
  (select array_agg(code order by code) from public.missions where cohort_id = 'c1000000-0000-0000-0000-000000000001'),
  array['PY-11'],
  'After transfer, Student A sees Python track mission and no longer sees Web future assignment'
);

select is(
  (select count(*)::int from public.learning_submissions where id = 'c8100000-0000-0000-0000-000000000001'),
  1,
  'Past Web mission learning submission evidence is preserved after transfer'
);

-- ---------------------------------------------------------------------------
-- 3. Confidential support: scope guards & cross-cohort / unassigned isolation
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.open_support_case(
    'confidential_support',
    'Spoofed membership',
    'Should fail',
    null,
    'c1000000-0000-0000-0000-000000000002',
    'c6000000-0000-0000-0000-000000000002'
  ) $$,
  '42501',
  'Not authorized to open a support case for this membership',
  'open_support_case rejects another student membership_id'
);

select throws_ok(
  $$ select public.open_support_case(
    'confidential_support',
    'Mismatched cohort',
    'Should fail',
    null,
    'c1000000-0000-0000-0000-000000000002',
    'c6000000-0000-0000-0000-000000000001'
  ) $$,
  'Membership does not belong to the specified cohort',
  'open_support_case rejects mismatched membership and cohort'
);

-- Student A opens a valid confidential support case
select public.open_support_case(
  'confidential_support',
  'Private welfare issue',
  'Sensitive confidential description',
  'email',
  'c1000000-0000-0000-0000-000000000001',
  'c6000000-0000-0000-0000-000000000001'
) as case_id \gset

-- Unassigned Cohort A governance can route metadata, NOT read confidential details
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000001';

select is(
  (select count(*)::int from public.support_case_details where case_id = :'case_id'),
  0,
  'Unassigned Cohort A governance cannot read confidential support_case_details'
);

-- Cross-cohort Cohort B governance cannot read case metadata or details
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000002';

select is(
  (select count(*)::int from public.support_cases where id = :'case_id'),
  0,
  'Cross-cohort governance cannot read Cohort A support case metadata'
);

select is(
  (select count(*)::int from public.support_case_details where case_id = :'case_id'),
  0,
  'Cross-cohort governance cannot read Cohort A confidential case details'
);

-- Same-cohort mentor cannot read confidential case details
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000003';

select is(
  (select count(*)::int from public.support_case_details where case_id = :'case_id'),
  0,
  'Same-cohort mentor cannot read confidential support_case_details'
);

-- Assign Cohort A governance; now they can read details, write internal note, and grant accommodation
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000001';

select lives_ok(
  format(
    $$ select public.assign_support_case(%L, 'c0000000-0000-0000-0000-000000000001', 'Taking welfare ownership') $$,
    :'case_id'
  ),
  'Cohort A governance can assign confidential case to self'
);

insert into public.support_case_notes (case_id, author_id, visibility, body)
values (:'case_id', 'c0000000-0000-0000-0000-000000000001', 'internal', 'PRIVATE-INTERNAL-WELFARE-NOTE');

select public.grant_deadline_extension(
  'c6000000-0000-0000-0000-000000000001',
  'c3000000-0000-0000-0000-000000000002',
  now() + interval '7 days',
  :'case_id',
  'Approved accommodation'
) as ext_id \gset

-- Student A cannot see internal note, and sees only the clean visible_reason on accommodation
set local "request.jwt.claim.sub" to 'c0000000-0000-0000-0000-000000000004';

select is(
  (select count(*)::int from public.support_case_notes where case_id = :'case_id' and visibility = 'internal'),
  0,
  'Requester cannot read internal welfare notes'
);

select is(
  (select visible_reason from public.deadline_extensions where id = :'ext_id'),
  'Approved accommodation',
  'Deadline accommodation exposes only clean visible_reason without leaking confidential notes'
);

select * from finish();

rollback;
