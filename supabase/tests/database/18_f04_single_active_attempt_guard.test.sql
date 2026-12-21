-- F04 Defense in Depth: Single Active Unassessed Attempt Guard Test
-- Verifies that a cohort membership can have at most one draft or submitted attempt.

begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

-- 1. Index existence check
select has_index(
  'public',
  'diagnostic_attempts',
  'diagnostic_attempts_one_active_unassessed_idx',
  'diagnostic_attempts_one_active_unassessed_idx partial index exists'
);

-- ---------------------------------------------------------------------------
-- Setup Fixtures
-- ---------------------------------------------------------------------------

insert into auth.users (id, email) values
  ('f0000000-0000-0000-0000-000000000001', 'guard_student@vedam.test'),
  ('f0000000-0000-0000-0000-000000000002', 'guard_staff@vedam.test')
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('f1000000-0000-0000-0000-000000000001', 'FTEST', 'Guard Test Cohort', 997, array[1]::smallint[])
on conflict do nothing;

insert into public.policies (id, key, title) values
  ('f0500000-0000-0000-0000-000000000001', 'consent', 'Consent Policy')
on conflict do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
) values (
  'f0600000-0000-0000-0000-000000000001',
  'f0500000-0000-0000-0000-000000000001',
  1,
  'approved',
  'f0000000-0000-0000-0000-000000000001',
  'f0000000-0000-0000-0000-000000000002',
  now(),
  now()
) on conflict do nothing;

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at
) values (
  'f1500000-0000-0000-0000-000000000001',
  'f0000000-0000-0000-0000-000000000001',
  'f1000000-0000-0000-0000-000000000001',
  1,
  'accepted',
  (select id from public.policy_versions limit 1),
  now(),
  'f0000000-0000-0000-0000-000000000002',
  now()
) on conflict do nothing;

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 'f1500000-0000-0000-0000-000000000001', 1, 'active')
on conflict do nothing;

-- 2. Insert initial draft attempt succeeds
select lives_ok(
  $$
    insert into public.diagnostic_attempts (
      id, membership_id, attempt_number, status, git_evidence
    ) values (
      'f3000000-0000-0000-0000-000000000001',
      'f2000000-0000-0000-0000-000000000001',
      1,
      'draft',
      'git init && git commit'
    );
  $$,
  'First draft attempt for membership inserts successfully'
);

-- 3. Concurrent/duplicate draft attempt is rejected by database constraint
select throws_ok(
  $$
    insert into public.diagnostic_attempts (
      id, membership_id, attempt_number, status, git_evidence
    ) values (
      'f3000000-0000-0000-0000-000000000002',
      'f2000000-0000-0000-0000-000000000001',
      2,
      'draft',
      'concurrent draft evidence'
    );
  $$,
  null,
  'Cannot insert a second draft attempt while first draft is active'
);

-- 4. Transition attempt 1 to submitted: attempting another draft while submitted is still rejected
update public.diagnostic_attempts
set status = 'submitted', submitted_at = now()
where id = 'f3000000-0000-0000-0000-000000000001';

select throws_ok(
  $$
    insert into public.diagnostic_attempts (
      id, membership_id, attempt_number, status, git_evidence
    ) values (
      'f3000000-0000-0000-0000-000000000003',
      'f2000000-0000-0000-0000-000000000001',
      2,
      'draft',
      'draft during review'
    );
  $$,
  null,
  'Cannot insert a second draft while previous attempt is under review (submitted)'
);

-- 5. Assessing attempt 1 allows attempt 2 to be created
update public.diagnostic_attempts
set status = 'assessed',
    assessed_by = 'f0000000-0000-0000-0000-000000000002',
    assessed_at = now(),
    recommended_pathway = 'foundation',
    feedback = 'Baseline completed. Please reattempt with debugging evidence.',
    reattempt_plan = 'Provide full reproduction steps in attempt 2.'
where id = 'f3000000-0000-0000-0000-000000000001';

select lives_ok(
  $$
    insert into public.diagnostic_attempts (
      id, membership_id, attempt_number, status, git_evidence
    ) values (
      'f3000000-0000-0000-0000-000000000004',
      'f2000000-0000-0000-0000-000000000001',
      2,
      'draft',
      'reattempt 2 draft evidence'
    );
  $$,
  'Once attempt 1 is assessed, attempt 2 draft inserts cleanly'
);

select * from finish();

rollback;
