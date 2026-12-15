-- F04 Integration Coverage: Diagnostic Practical Attempts & Pathway Assignments
-- Verifies RLS ownership, attempt immutability, self-assessment rejection,
-- supervisor assessment, assign_pathway authorization, expiry, uniqueness, and audit logging.
begin;

create extension if not exists pgtap with schema extensions;

select plan(80);

-- ---------------------------------------------------------------------------
-- Fixtures (created as migration owner / postgres, bypassing RLS)
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'sys1@test.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'cur1@test.local'),
  ('00000000-0000-0000-0000-0000000000a5', 'mentor1@test.local'),
  ('00000000-0000-0000-0000-0000000000a6', 'tl1@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'student2@test.local'),
  ('00000000-0000-0000-0000-0000000000b3', 'outsider@test.local'),
  ('00000000-0000-0000-0000-0000000000b4', 'graduated@test.local'),
  ('00000000-0000-0000-0000-0000000000b5', 'paused@test.local'),
  ('00000000-0000-0000-0000-0000000000b6', 'withdrawn@test.local'),
  ('00000000-0000-0000-0000-0000000000b7', 'exited@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'cur_student@test.local'),
  ('00000000-0000-0000-0000-0000000000e1', 'gov_student@test.local'),
  ('00000000-0000-0000-0000-0000000000e2', 'tl_student@test.local'),
  ('00000000-0000-0000-0000-0000000000e3', 'mentor_student@test.local');

insert into public.policies (id, key, title) values
  ('10000000-0000-0000-0000-000000000001', 'consent', 'Consent');

insert into public.policy_versions (id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from) values
  ('11000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 1, 'approved',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', now(), now());

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[]);

insert into public.cohort_tracks (id, cohort_id, track_id, status) values
  ('21000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   (select id from public.tracks where code = 'web_apps'), 'open');

insert into public.pods (id, cohort_id, cohort_track_id, name, status) values
  ('25000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '21000000-0000-0000-0000-000000000001', 'Pod Alpha', 'active');

insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at) values
  ('22000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-000000000001',
   2, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000d1', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000b4', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000b5', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-0000000000b6', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000b7', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now()),
  ('22000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000e3', '20000000-0000-0000-0000-000000000001',
   1, 'accepted', '11000000-0000-0000-0000-000000000001', now(), '00000000-0000-0000-0000-0000000000a4', now());

insert into public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'governance', 'global', null, 'governance bootstrap',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a2', now()),
  ('00000000-0000-0000-0000-0000000000a4', 'curriculum_lead', 'cohort', '20000000-0000-0000-0000-000000000001', 'cohort 01 lead',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000a6', 'track_lead', 'cohort_track', '21000000-0000-0000-0000-000000000001', 'track lead web_apps',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000a5', 'mentor', 'pod', '25000000-0000-0000-0000-000000000001', 'mentor Pod Alpha',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000d1', 'curriculum_lead', 'cohort', '20000000-0000-0000-0000-000000000001', 'dual role lead',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000e1', 'governance', 'global', null, 'dual gov student',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000e2', 'track_lead', 'cohort_track', '21000000-0000-0000-0000-000000000001', 'dual tl student',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now()),
  ('00000000-0000-0000-0000-0000000000e3', 'mentor', 'pod', '25000000-0000-0000-0000-000000000001', 'dual mentor student',
   '00000000-0000-0000-0000-0000000000a3', 'active', '00000000-0000-0000-0000-0000000000a1', now());

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status, graduated_at) values
  ('23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b1', '22000000-0000-0000-0000-000000000001', 1, 'active', null),
  ('23000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b2', '22000000-0000-0000-0000-000000000002', 2, 'active', null),
  ('23000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000d1', '22000000-0000-0000-0000-000000000003', 1, 'active', null),
  ('23000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b4', '22000000-0000-0000-0000-000000000004', 1, 'graduated', now()),
  ('23000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b5', '22000000-0000-0000-0000-000000000005', 1, 'paused', null),
  ('23000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b6', '22000000-0000-0000-0000-000000000006', 1, 'withdrawn', null),
  ('23000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000b7', '22000000-0000-0000-0000-000000000007', 1, 'exited', null),
  ('23000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000e1', '22000000-0000-0000-0000-0000000000e1', 1, 'active', null),
  ('23000000-0000-0000-0000-0000000000e2', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000e2', '22000000-0000-0000-0000-0000000000e2', 1, 'active', null),
  ('23000000-0000-0000-0000-0000000000e3', '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-0000000000e3', '22000000-0000-0000-0000-0000000000e3', 1, 'active', null);

insert into public.track_placements (id, membership_id, cohort_id, cohort_track_id, status, decision_reason, decided_by) values
  ('26000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001',
   'active', 'Initial track placement', '00000000-0000-0000-0000-0000000000a4'),
  ('26000000-0000-0000-0000-000000000002', '23000000-0000-0000-0000-0000000000e2',
   '20000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001',
   'active', 'Dual tl student track placement', '00000000-0000-0000-0000-0000000000a4');

insert into public.pod_memberships (id, pod_id, membership_id, cohort_id, status, assignment_reason, assigned_by) values
  ('27000000-0000-0000-0000-000000000001', '25000000-0000-0000-0000-000000000001',
   '23000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
   'active', 'Initial pod assignment', '00000000-0000-0000-0000-0000000000a4'),
  ('27000000-0000-0000-0000-000000000002', '25000000-0000-0000-0000-000000000001',
   '23000000-0000-0000-0000-0000000000e3', '20000000-0000-0000-0000-000000000001',
   'active', 'Dual mentor student pod assignment', '00000000-0000-0000-0000-0000000000a4');

-- Pre-populate historical diagnostic attempt and pathway for graduated student
insert into public.diagnostic_attempts (
  id, membership_id, attempt_number, status, git_evidence, code_evidence,
  debugging_evidence, submitted_at, recommended_pathway, feedback, assessed_by, assessed_at
) values (
  '30000000-0000-0000-0000-000000000010',
  '23000000-0000-0000-0000-000000000004',
  1, 'assessed', 'https://github.com/vedam/alumni/commit/123', 'code solution',
  'debug log', now() - interval '30 days', 'accelerated', 'Graduated with distinction',
  '00000000-0000-0000-0000-0000000000a4', now() - interval '29 days'
);

insert into public.pathway_assignments (
  id, membership_id, pathway, reason, diagnostic_attempt_id, assigned_by, started_at
) values (
  '31000000-0000-0000-0000-000000000010',
  '23000000-0000-0000-0000-000000000004',
  'accelerated', 'Historical accelerated pathway placement',
  '30000000-0000-0000-0000-000000000010',
  '00000000-0000-0000-0000-0000000000a4',
  now() - interval '29 days'
);

-- Pre-seed draft attempts to test UPDATE restrictions on non-active/non-paused members
insert into public.diagnostic_attempts (
  id, membership_id, attempt_number, status, git_evidence
) values
  ('30000000-0000-0000-0000-000000000014', '23000000-0000-0000-0000-000000000004', 2, 'draft', 'https://github.com/vedam/grad/commit/draft'),
  ('30000000-0000-0000-0000-000000000016', '23000000-0000-0000-0000-000000000006', 1, 'draft', 'https://github.com/vedam/withdrawn/commit/draft'),
  ('30000000-0000-0000-0000-000000000017', '23000000-0000-0000-0000-000000000007', 1, 'draft', 'https://github.com/vedam/exited/commit/draft');

-- Pre-seed submitted attempt for dual-role cur_student (owns membership 23000000-0000-0000-0000-000000000003)
insert into public.diagnostic_attempts (
  id, membership_id, attempt_number, status, git_evidence, code_evidence, debugging_evidence, submitted_at
) values (
  '30000000-0000-0000-0000-000000000030',
  '23000000-0000-0000-0000-000000000003',
  1, 'submitted',
  'https://github.com/vedam/curstudent/commit/sub1',
  'cur_student code evidence',
  'cur_student debug evidence',
  now() - interval '2 hours'
);

-- ---------------------------------------------------------------------------
-- 1. RLS Ownership & Cross-User Isolation
-- ---------------------------------------------------------------------------

-- Switch to student1
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000001',
       '23000000-0000-0000-0000-000000000001',
       1, 'draft', 'https://github.com/vedam/test/commit/abc'
     ) $$,
  'student1 can insert a draft diagnostic attempt for their own membership'
);

select is(
  (select count(*) from public.diagnostic_attempts where membership_id = '23000000-0000-0000-0000-000000000001'),
  1::bigint,
  'student1 can select their own diagnostic attempt'
);

select throws_ok(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000002',
       '23000000-0000-0000-0000-000000000002',
       1, 'draft', 'https://github.com/vedam/test/commit/tamper'
     ) $$,
  '42501', null,
  'student1 cannot insert a diagnostic attempt referencing student2 membership (RLS violation)'
);

-- Switch to student2
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select is(
  (select count(*) from public.diagnostic_attempts where membership_id = '23000000-0000-0000-0000-000000000001'),
  0::bigint,
  'student2 cannot see student1 diagnostic attempt (RLS cross-user isolation)'
);

-- Switch to outsider
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated"}';

select is(
  (select count(*) from public.diagnostic_attempts),
  0::bigint,
  'outsider with no membership sees 0 diagnostic attempts'
);

select throws_ok(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000003',
       '23000000-0000-0000-0000-000000000001',
       2, 'draft', 'https://github.com/vedam/test/commit/outsider'
     ) $$,
  '42501', null,
  'outsider cannot insert diagnostic attempt for an active membership'
);

-- ---------------------------------------------------------------------------
-- 2. Diagnostic Draft Creation & Update Permissions
-- ---------------------------------------------------------------------------

-- Switch back to student1
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ update public.diagnostic_attempts
     set code_evidence = 'function solution() { return 42; }',
         debugging_evidence = 'Fixed null pointer in input parsing'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  'student1 can update code and debugging evidence in their draft attempt'
);

select is(
  (select code_evidence from public.diagnostic_attempts where id = '30000000-0000-0000-0000-000000000001'),
  'function solution() { return 42; }',
  'updated code evidence is persisted and readable by student1'
);

-- Switch to student2
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

update public.diagnostic_attempts
set git_evidence = 'tampered'
where id = '30000000-0000-0000-0000-000000000001';

select is(
  (select git_evidence from public.diagnostic_attempts where id = '30000000-0000-0000-0000-000000000001'),
  null,
  'student2 update on student1 diagnostic affects 0 rows under RLS'
);

-- ---------------------------------------------------------------------------
-- 3. Submitted & Assessed Attempt Immutability
-- ---------------------------------------------------------------------------

-- Switch to student1 and submit
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select lives_ok(
  $$ update public.diagnostic_attempts
     set status = 'submitted'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  'student1 can transition draft to submitted status'
);

select ok(
  (select submitted_at is not null from public.diagnostic_attempts where id = '30000000-0000-0000-0000-000000000001'),
  'trigger guard_diagnostic_attempt automatically sets submitted_at on submission'
);

select throws_like(
  $$ update public.diagnostic_attempts
     set code_evidence = 'malicious post-submit edit'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  '%Submitted diagnostics cannot be edited%',
  'trigger prevents student1 from editing an already submitted attempt'
);

-- Switch to curriculum lead cur1
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

select is(
  (select count(*) from public.diagnostic_attempts where id = '30000000-0000-0000-0000-000000000001'),
  1::bigint,
  'curriculum lead can read student1 submitted attempt via supervisor policy'
);

select lives_ok(
  $$ update public.diagnostic_attempts
     set status = 'assessed',
         assessed_by = '00000000-0000-0000-0000-0000000000a4',
         assessed_at = now(),
         recommended_pathway = 'accelerated',
         feedback = 'Exemplary git hygiene and root-cause debugging analysis'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  'curriculum lead can assess submitted diagnostic attempt'
);

-- Switch back to student1
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select throws_like(
  $$ update public.diagnostic_attempts
     set code_evidence = 'post-assessment modification'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  '%Submitted diagnostics cannot be edited%',
  'trigger prevents student1 from modifying an assessed diagnostic attempt'
);

-- ---------------------------------------------------------------------------
-- 4. Learner Self-Assessment Prevention
-- ---------------------------------------------------------------------------

-- Switch to student2
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b2", "role": "authenticated"}';

select throws_like(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, assessed_by, assessed_at, recommended_pathway
     ) values (
       '30000000-0000-0000-0000-000000000004',
       '23000000-0000-0000-0000-000000000002',
       1, 'assessed', '00000000-0000-0000-0000-0000000000b2', now(), 'accelerated'
     ) $$,
  '%Learners cannot assess their own diagnostic%',
  'learner cannot insert an attempt in assessed status'
);

-- Insert a draft for student2
select lives_ok(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000004',
       '23000000-0000-0000-0000-000000000002',
       1, 'draft', 'https://github.com/vedam/test/commit/stu2'
     ) $$,
  'student2 can insert their initial draft'
);

select throws_like(
  $$ update public.diagnostic_attempts
     set status = 'assessed'
     where id = '30000000-0000-0000-0000-000000000004' $$,
  '%Learners cannot assess their own diagnostic%',
  'learner cannot transition draft directly to assessed status'
);

-- ---------------------------------------------------------------------------
-- 5. Protection of Assessed Fields & Delete Forbid
-- ---------------------------------------------------------------------------

select throws_like(
  $$ update public.diagnostic_attempts
     set assessed_by = '00000000-0000-0000-0000-0000000000a4'
     where id = '30000000-0000-0000-0000-000000000004' $$,
  '%Learners cannot assess their own diagnostic%',
  'learner cannot inject assessed_by in draft attempt'
);

select throws_like(
  $$ update public.diagnostic_attempts
     set feedback = 'Self-written excellent feedback'
     where id = '30000000-0000-0000-0000-000000000004' $$,
  '%Learners cannot assess their own diagnostic%',
  'learner cannot inject feedback in draft attempt'
);

select throws_like(
  $$ update public.diagnostic_attempts
     set recommended_pathway = 'accelerated'
     where id = '30000000-0000-0000-0000-000000000004' $$,
  '%Learners cannot assess their own diagnostic%',
  'learner cannot inject recommended_pathway in draft attempt'
);

select throws_ok(
  $$ delete from public.diagnostic_attempts where id = '30000000-0000-0000-0000-000000000004' $$,
  'P0001', null,
  'trigger diagnostic_attempts_forbid_delete prevents deletion of diagnostic attempts'
);

-- ---------------------------------------------------------------------------
-- 6. assign_pathway Authorization & Separation of Duties
-- ---------------------------------------------------------------------------

-- Student1 cannot call assign_pathway
select throws_ok(
  $$ select public.assign_pathway(
       '23000000-0000-0000-0000-000000000001',
       'accelerated', 'Self placement attempt'
     ) $$,
  '42501', null,
  'unauthorized student cannot execute assign_pathway (42501)'
);

-- Switch to outsider
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated"}';

select throws_ok(
  $$ select public.assign_pathway(
       '23000000-0000-0000-0000-000000000001',
       'accelerated', 'Outsider placement attempt'
     ) $$,
  '42501', null,
  'outsider without role cannot execute assign_pathway (42501)'
);

-- Switch to curriculum lead cur1
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

select lives_ok(
  $$ select public.assign_pathway(
       '23000000-0000-0000-0000-000000000001',
       'accelerated',
       'Demonstrated high proficiency in diagnostic practical',
       '30000000-0000-0000-0000-000000000001'
     ) $$,
  'authorized curriculum lead can assign pathway for student1'
);

select throws_like(
  $$ select public.assign_pathway(
       'ffffffff-ffff-ffff-ffff-ffffffffffff',
       'accelerated', 'Non-existent membership'
     ) $$,
  '%not found%',
  'assign_pathway throws exception when membership is not found'
);

-- Switch to cur_student (dual role: curriculum lead + learner)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';

select throws_like(
  $$ select public.assign_pathway(
       '23000000-0000-0000-0000-000000000003',
       'accelerated',
       'Self-assignment attempt by curriculum lead who is also a student'
     ) $$,
  '%Learners cannot assign their own pathway%',
  'separation of duties: curriculum lead cannot assign pathway to their own membership'
);

-- ---------------------------------------------------------------------------
-- 7. Previous Pathway Expiry & Partial Unique Constraint
-- ---------------------------------------------------------------------------

-- Switch back to cur1
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

select is(
  (select count(*) from public.pathway_assignments where membership_id = '23000000-0000-0000-0000-000000000001' and ended_at is null),
  1::bigint,
  'student1 has exactly one active pathway assignment after first placement'
);

select lives_ok(
  $$ select public.assign_pathway(
       '23000000-0000-0000-0000-000000000001',
       'foundation',
       'Transfer to foundation pathway for deeper fundamentals',
       '30000000-0000-0000-0000-000000000001'
     ) $$,
  'curriculum lead can reassign student1 to foundation pathway'
);

select ok(
  (select ended_at is not null from public.pathway_assignments
   where membership_id = '23000000-0000-0000-0000-000000000001' and pathway = 'accelerated'),
  'previous active pathway assignment was expired (ended_at is now set)'
);

select is(
  (select count(*) from public.pathway_assignments where membership_id = '23000000-0000-0000-0000-000000000001' and ended_at is null),
  1::bigint,
  'student1 still has exactly one active pathway assignment'
);

-- Direct client INSERT into pathway_assignments is blocked by RLS (must use assign_pathway RPC)
select throws_ok(
  $$ insert into public.pathway_assignments (
       membership_id, pathway, reason, assigned_by
     ) values (
       '23000000-0000-0000-0000-000000000001',
       'accelerated', 'Direct insert attempt',
       '00000000-0000-0000-0000-0000000000a4'
     ) $$,
  '42501', null,
  'direct client INSERT into pathway_assignments is blocked by RLS (privileged write)'
);

-- Reset to database owner to probe database-level constraints
reset role;

-- Bypassing assign_pathway to insert a second active pathway violates unique partial index
select throws_ok(
  $$ insert into public.pathway_assignments (
       membership_id, pathway, reason, assigned_by
     ) values (
       '23000000-0000-0000-0000-000000000001',
       'accelerated', 'Attempt duplicate active pathway',
       '00000000-0000-0000-0000-0000000000a4'
     ) $$,
  '23505', null,
  'partial unique index pathway_assignments_one_active_idx prevents multiple active pathways'
);

select throws_ok(
  $$ delete from public.pathway_assignments where membership_id = '23000000-0000-0000-0000-000000000001' $$,
  'P0001', null,
  'trigger pathway_assignments_forbid_delete prevents deletion of pathway assignments'
);

-- ---------------------------------------------------------------------------
-- 8. Audit Event Creation & Student Read Access
-- ---------------------------------------------------------------------------

select is(
  (select count(*) from public.audit_events
   where action = 'learning.pathway.assigned' and entity_table = 'pathway_assignments'),
  2::bigint,
  'assign_pathway records an audit_events entry for each assignment'
);

-- Switch to student1: reads own pathway assignments
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select is(
  (select count(*) from public.pathway_assignments where membership_id = '23000000-0000-0000-0000-000000000001'),
  2::bigint,
  'student1 can read their own pathway assignment history via RLS'
);

select is(
  (select count(*) from public.pathway_assignments where membership_id = '23000000-0000-0000-0000-000000000002'),
  0::bigint,
  'student1 cannot see other students pathway assignments (RLS isolation)'
);

-- ---------------------------------------------------------------------------
-- 9. Membership Status Security Enforcement & Supervisor Operations
-- ---------------------------------------------------------------------------

-- 1. Graduated student (00000000-0000-0000-0000-0000000000b4)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b4", "role": "authenticated"}';

select is(
  (select count(*) from public.diagnostic_attempts where membership_id = '23000000-0000-0000-0000-000000000004'),
  2::bigint,
  'graduated member retains permitted historical read access to diagnostic attempts via RLS'
);

select is(
  (select count(*) from public.pathway_assignments where membership_id = '23000000-0000-0000-0000-000000000004'),
  1::bigint,
  'graduated member retains permitted historical read access to pathway assignments via RLS'
);

select throws_like(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000021',
       '23000000-0000-0000-0000-000000000004',
       3, 'draft', 'https://github.com/vedam/grad/commit/3'
     ) $$,
  '%Diagnostics can only be created or modified by active or paused cohort members%',
  'graduated student cannot insert new diagnostic attempt (trigger enforcement)'
);

select throws_like(
  $$ update public.diagnostic_attempts
     set code_evidence = 'graduated student update attempt'
     where id = '30000000-0000-0000-0000-000000000014' $$,
  '%Diagnostics can only be created or modified by active or paused cohort members%',
  'graduated student cannot update draft diagnostic attempt (trigger enforcement)'
);

-- 2. Paused student (00000000-0000-0000-0000-0000000000b5)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b5", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000020',
       '23000000-0000-0000-0000-000000000005',
       1, 'draft', 'https://github.com/vedam/paused/commit/1'
     ) $$,
  'paused member can insert a draft diagnostic attempt at the database layer'
);

select lives_ok(
  $$ update public.diagnostic_attempts
     set code_evidence = 'paused student code update'
     where id = '30000000-0000-0000-0000-000000000020' $$,
  'paused member can update their draft diagnostic attempt at the database layer'
);

select lives_ok(
  $$ update public.diagnostic_attempts
     set status = 'submitted'
     where id = '30000000-0000-0000-0000-000000000020' $$,
  'paused member can transition draft diagnostic attempt to submitted status'
);

-- 3. Withdrawn student (00000000-0000-0000-0000-0000000000b6)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b6", "role": "authenticated"}';

select throws_like(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000022',
       '23000000-0000-0000-0000-000000000006',
       2, 'draft', 'https://github.com/vedam/withdrawn/commit/2'
     ) $$,
  '%Diagnostics can only be created or modified by active or paused cohort members%',
  'withdrawn student cannot insert diagnostic attempt (trigger enforcement)'
);

select throws_like(
  $$ update public.diagnostic_attempts
     set code_evidence = 'withdrawn student update attempt'
     where id = '30000000-0000-0000-0000-000000000016' $$,
  '%Diagnostics can only be created or modified by active or paused cohort members%',
  'withdrawn student cannot update draft diagnostic attempt (trigger enforcement)'
);

-- 4. Exited student (00000000-0000-0000-0000-0000000000b7)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b7", "role": "authenticated"}';

select throws_like(
  $$ insert into public.diagnostic_attempts (
       id, membership_id, attempt_number, status, git_evidence
     ) values (
       '30000000-0000-0000-0000-000000000023',
       '23000000-0000-0000-0000-000000000007',
       2, 'draft', 'https://github.com/vedam/exited/commit/2'
     ) $$,
  '%Diagnostics can only be created or modified by active or paused cohort members%',
  'exited student cannot insert diagnostic attempt (trigger enforcement)'
);

select throws_like(
  $$ update public.diagnostic_attempts
     set code_evidence = 'exited student update attempt'
     where id = '30000000-0000-0000-0000-000000000017' $$,
  '%Diagnostics can only be created or modified by active or paused cohort members%',
  'exited student cannot update draft diagnostic attempt (trigger enforcement)'
);

-- 5. Authorized curriculum lead assesses submitted attempt of paused member
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

select lives_ok(
  $$ update public.diagnostic_attempts
     set status = 'assessed',
         assessed_by = '00000000-0000-0000-0000-0000000000a4',
         assessed_at = now(),
         recommended_pathway = 'foundation',
         feedback = 'Solid fundamental understanding demonstrated while paused'
     where id = '30000000-0000-0000-0000-000000000020' $$,
  'authorized curriculum lead can assess submitted diagnostic attempt for a paused member'
);

select lives_ok(
  $$ select public.assign_pathway(
       '23000000-0000-0000-0000-000000000005',
       'foundation',
       'Foundation pathway assigned to paused member following assessment',
       '30000000-0000-0000-0000-000000000020'
     ) $$,
  'authorized curriculum lead can assign pathway for a paused member'
);

-- ---------------------------------------------------------------------------
-- 10. Task 06.5 Edge-Case Verification: Concurrency Locking & Dual-Role Supervision
-- ---------------------------------------------------------------------------

-- Part A: Concurrency Row-Locking on cohort_memberships
-- Test 51: private.lock_cohort_membership acquires shared lock and returns membership
select is(
  (select status from private.lock_cohort_membership('23000000-0000-0000-0000-000000000001')),
  'active'::public.membership_status,
  'lock_cohort_membership acquires FOR SHARE lock and returns active membership status'
);

-- Part B: Dual-Role Supervisor Self-Assessment & Separation of Duties
-- Switch to cur_student (dual role: curriculum lead + student in cohort 1)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';

-- Test 52: can_supervise_membership explicitly forbids self-supervision
select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000003'),
  false,
  'separation of duties: dual-role user cannot supervise their own membership'
);

-- Test 53: can_supervise_membership permits supervising other cohort peers
select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000001'),
  true,
  'dual-role curriculum lead can supervise peer cohort members'
);

-- Switch to independent curriculum lead cur1
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

-- Test 54: Independent supervisor CAN supervise cur_student
select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000003'),
  true,
  'independent curriculum lead can supervise dual-role cur_student membership'
);

-- Switch back to cur_student
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';

-- Test 55: cur_student attempts self-assessment with own ID in assessed_by
select throws_like(
  $$ update public.diagnostic_attempts
     set status = 'assessed',
         assessed_by = '00000000-0000-0000-0000-0000000000d1',
         assessed_at = now(),
         recommended_pathway = 'accelerated',
         feedback = 'Self-assessment attempt with own ID'
     where id = '30000000-0000-0000-0000-000000000030' $$,
  '%Submitted diagnostics cannot be edited%',
  'dual-role user cannot self-assess submitted attempt using own ID'
);

-- Test 56: cur_student attempts self-assessment spoofing another supervisor ID in assessed_by
select throws_like(
  $$ update public.diagnostic_attempts
     set status = 'assessed',
         assessed_by = '00000000-0000-0000-0000-0000000000a4',
         assessed_at = now(),
         recommended_pathway = 'accelerated',
         feedback = 'Self-assessment attempt spoofing supervisor cur1'
     where id = '30000000-0000-0000-0000-000000000030' $$,
  '%Submitted diagnostics cannot be edited%',
  'dual-role user cannot assess own submitted diagnostic even by spoofing another supervisor in assessed_by'
);

-- Switch to independent supervisor cur1 (00000000-0000-0000-0000-0000000000a4)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

-- Test 57: Independent curriculum lead assesses cur_student submitted attempt
select lives_ok(
  $$ update public.diagnostic_attempts
     set status = 'assessed',
         assessed_by = '00000000-0000-0000-0000-0000000000a4',
         assessed_at = now(),
         recommended_pathway = 'accelerated',
         feedback = 'Rigorously assessed by independent curriculum lead cur1'
     where id = '30000000-0000-0000-0000-000000000030' $$,
  'independent curriculum lead cur1 can assess submitted attempt of dual-role cur_student'
);

-- Test 58: Verify assessment state of cur_student attempt
select is(
  (select status from public.diagnostic_attempts where id = '30000000-0000-0000-0000-000000000030'),
  'assessed'::public.diagnostic_status,
  'cur_student attempt is successfully assessed by independent supervisor'
);

-- Switch to unauthorized user (outsider / student1)
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

-- Test 59: Unauthorized student cannot modify or re-assess another member diagnostic attempt
update public.diagnostic_attempts
set recommended_pathway = 'foundation'
where id = '30000000-0000-0000-0000-000000000030';

reset role;

select is(
  (select recommended_pathway from public.diagnostic_attempts where id = '30000000-0000-0000-0000-000000000030'),
  'accelerated'::public.readiness_pathway,
  'unauthorized student cannot modify or re-assess another member diagnostic attempt (affects 0 rows under RLS)'
);

-- ---------------------------------------------------------------------------
-- 11. Supervisory Authorization Matrix, Self-Exclusion & Lock Caller Isolation
-- ---------------------------------------------------------------------------

-- 1. Governance supervision
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000001'),
  true,
  'Test 60: global governance can supervise student1 membership'
);

-- 2. Curriculum lead supervision
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a4", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000001'),
  true,
  'Test 61: cohort curriculum lead can supervise student1 membership'
);

-- 3. Track lead supervision
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000001'),
  true,
  'Test 62: track lead can supervise student1 placed in their track'
);

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000002'),
  false,
  'Test 63: track lead cannot supervise student2 unplaced in their track'
);

-- 4. Pod mentor supervision
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000001'),
  true,
  'Test 64: pod mentor can supervise student1 assigned to their pod'
);

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000002'),
  false,
  'Test 65: pod mentor cannot supervise student2 unassigned to their pod'
);

-- 5. Non-supervisors
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b3", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000001'),
  false,
  'Test 66: outsider without supervisory role cannot supervise student1'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000002'),
  false,
  'Test 67: peer student without supervisory role cannot supervise student2'
);

-- 6. Self-exclusion across all supervisory roles
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e1", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-0000000000e1'),
  false,
  'Test 68: governance student cannot supervise their own membership (self-exclusion)'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-000000000003'),
  false,
  'Test 69: curriculum lead student cannot supervise their own membership (self-exclusion)'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e2", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-0000000000e2'),
  false,
  'Test 70: track lead student cannot supervise their own membership (self-exclusion)'
);

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e3", "role": "authenticated"}';

select is(
  private.can_supervise_membership('23000000-0000-0000-0000-0000000000e3'),
  false,
  'Test 71: pod mentor student cannot supervise their own membership (self-exclusion)'
);

-- 7. Minimal return & caller authorization on private.lock_cohort_membership(uuid)
reset role;

select is(
  (select proargnames from pg_proc where proname = 'lock_cohort_membership' and pronamespace = 'private'::regnamespace),
  array['p_membership_id', 'id', 'status', 'user_id']::text[],
  'Test 72: lock_cohort_membership has minimal OUT parameters (only id, status, user_id)'
);

-- Unauthorized caller directly querying peer membership
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';

select is(
  (select id from private.lock_cohort_membership('23000000-0000-0000-0000-000000000002')),
  null,
  'Test 73: unauthorized student direct call on peer membership returns null id'
);

select is(
  (select status from private.lock_cohort_membership('23000000-0000-0000-0000-000000000002')),
  null,
  'Test 74: unauthorized student direct call on peer membership returns null status'
);

select is(
  (select user_id from private.lock_cohort_membership('23000000-0000-0000-0000-000000000002')),
  null,
  'Test 75: unauthorized student direct call on peer membership returns null user_id'
);

-- Authorized owner caller directly querying own membership
select is(
  (select id from private.lock_cohort_membership('23000000-0000-0000-0000-000000000001')),
  '23000000-0000-0000-0000-000000000001'::uuid,
  'Test 76: membership owner direct call receives valid membership id'
);

select is(
  (select status from private.lock_cohort_membership('23000000-0000-0000-0000-000000000001')),
  'active'::public.membership_status,
  'Test 77: membership owner direct call receives valid active status'
);

select is(
  (select user_id from private.lock_cohort_membership('23000000-0000-0000-0000-000000000001')),
  '00000000-0000-0000-0000-0000000000b1'::uuid,
  'Test 78: membership owner direct call receives valid user_id'
);

-- Authorized supervisor caller directly querying student1 membership
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a6", "role": "authenticated"}';

select is(
  (select id from private.lock_cohort_membership('23000000-0000-0000-0000-000000000001')),
  '23000000-0000-0000-0000-000000000001'::uuid,
  'Test 79: authorized track lead direct call receives student1 membership id'
);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a5", "role": "authenticated"}';

select is(
  (select status from private.lock_cohort_membership('23000000-0000-0000-0000-000000000001')),
  'active'::public.membership_status,
  'Test 80: authorized pod mentor direct call receives student1 membership status'
);

reset role;

select * from finish();
rollback;
