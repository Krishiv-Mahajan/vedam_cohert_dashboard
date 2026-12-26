begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email) values
  ('f2300000-0000-4000-8000-000000000001', 'project-owner@example.test'),
  ('f2300000-0000-4000-8000-000000000002', 'project-peer@example.test'),
  ('f2300000-0000-4000-8000-000000000003', 'project-outsider@example.test');

insert into public.policies (id, key, title) values
  ('f2300000-0000-4000-8000-000000000010', 'f23_test_consent', 'F23 Test Consent');

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('f2300000-0000-4000-8000-000000000011', 'f2300000-0000-4000-8000-000000000010', 1, 'approved', '{}', '{}',
   'f2300000-0000-4000-8000-000000000002', 'f2300000-0000-4000-8000-000000000003', now(), now());

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('f2300000-0000-4000-8000-000000000020', 'F23-TEST', 'Project incubation cohort', 1, array[1]::smallint[]);

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
  consent_given_at, decided_by, decided_at
) values
  ('f2300000-0000-4000-8000-000000000030', 'f2300000-0000-4000-8000-000000000001', 'f2300000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2300000-0000-4000-8000-000000000011', now(), 'f2300000-0000-4000-8000-000000000003', now()),
  ('f2300000-0000-4000-8000-000000000031', 'f2300000-0000-4000-8000-000000000002', 'f2300000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2300000-0000-4000-8000-000000000011', now(), 'f2300000-0000-4000-8000-000000000003', now());

insert into public.cohort_memberships (cohort_id, user_id, application_id, academic_year, status) values
  ('f2300000-0000-4000-8000-000000000020', 'f2300000-0000-4000-8000-000000000001', 'f2300000-0000-4000-8000-000000000030', 1, 'active'),
  ('f2300000-0000-4000-8000-000000000020', 'f2300000-0000-4000-8000-000000000002', 'f2300000-0000-4000-8000-000000000031', 1, 'active');

set local role authenticated;
set local request.jwt.claims = '{"sub":"f2300000-0000-4000-8000-000000000001","role":"authenticated"}';

select is(
  public.save_project_draft('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000020',
                            '  Private draft  ', 'builder'),
  'f2300000-0000-4000-8000-000000000040'::uuid,
  'A cohort member can save an incomplete draft'
);

select results_eq(
  $$ select name, status::text, purpose, repository_id, listed_at
     from public.projects where id = 'f2300000-0000-4000-8000-000000000040' $$,
  $$ values ('Private draft'::text, 'incubating'::text, null::text, null::uuid, null::timestamptz) $$,
  'An incomplete draft stays in incubation without a repository or listing'
);

select is(
  (select role::text from public.project_members where project_id = 'f2300000-0000-4000-8000-000000000040' and user_id = auth.uid()),
  'owner', 'Draft creation assigns the creator as owner'
);

select is(
  public.save_project_draft('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000020',
                            'Private draft', 'builder'),
  'f2300000-0000-4000-8000-000000000040'::uuid, 'Retrying the original submission returns the same draft'
);

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000020',
                                      'Missing version', 'builder') $$,
  'P2301', 'Project draft has changed', 'Changing an existing draft requires the edit version'
);

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000041', 'f2300000-0000-4000-8000-000000000020',
                                      'Unsafe example', 'upstream', p_working_example_url => 'javascript:alert(1)') $$,
  '22023', 'Invalid draft fields', 'The RPC rejects unsafe URL schemes'
);

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000040',
     'f2300000-0000-4000-8000-000000000020','Bad ports','builder',
     p_working_example_url => 'https://example.test:65536/demo') $$,
  '22023','Invalid draft fields','Direct draft RPC rejects an out-of-range working example port'
);
select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000040',
     'f2300000-0000-4000-8000-000000000020','Bad host','builder',
     p_contributor_docs_url => 'https://example.test.42/docs') $$,
  '22023','Invalid draft fields','Direct draft RPC rejects a host that the browser cannot parse'
);

select lives_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000020',
                                      'Updated draft', 'upstream', 'Describe the problem', 'MIT',
                                      'https://example.test/demo', 'https://example.test/docs',
                                      (select updated_at from public.projects where id = 'f2300000-0000-4000-8000-000000000040')) $$,
  'The owner can update a draft with the current version'
);

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000020',
                                      'Stale edit', 'builder', p_expected_updated_at => now() - interval '1 second') $$,
  'P2301', 'Project draft has changed', 'A stale edit cannot overwrite the latest draft'
);

select throws_ok(
  $$ update public.projects set name = 'Direct write' where id = 'f2300000-0000-4000-8000-000000000040' $$,
  '42501', 'permission denied for table projects', 'Even the owner must use a command to write'
);

set local request.jwt.claims = '{"sub":"f2300000-0000-4000-8000-000000000002","role":"authenticated"}';

select is(
  (select count(*) from public.projects where id = 'f2300000-0000-4000-8000-000000000040'),
  0::bigint, 'Another cohort member cannot read a private draft'
);

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000020',
                                      'Impersonated retry', 'builder') $$,
  '42501', 'Project is unavailable', 'Reusing another owner’s project ID cannot overwrite it'
);

reset role;

insert into public.project_members (project_id, user_id, role) values
  ('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000002', 'maintainer');

set local role authenticated;

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000040', 'f2300000-0000-4000-8000-000000000020',
                                      'Maintainer edit', 'builder',
                                      p_expected_updated_at => (select updated_at from public.projects
                                                                where id = 'f2300000-0000-4000-8000-000000000040')) $$,
  '42501', 'Project is unavailable', 'A maintainer with read access cannot edit the draft'
);

set local request.jwt.claims = '{"sub":"f2300000-0000-4000-8000-000000000003","role":"authenticated"}';

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000042', 'f2300000-0000-4000-8000-000000000020',
                                      'Outsider draft', 'builder') $$,
  '42501', 'Project is unavailable', 'A user outside the cohort cannot create a draft'
);

reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000042', 'f2300000-0000-4000-8000-000000000020',
                                      'Anonymous draft', 'builder') $$,
  '42501', 'permission denied for function save_project_draft', 'Anonymous callers cannot execute the draft command'
);

reset role;

select is(
  (select count(*) from public.audit_events
   where entity_id = 'f2300000-0000-4000-8000-000000000040' and action = 'project.draft.created'),
  1::bigint, 'Draft creation and retry produce one creation audit event'
);

select results_eq(
  $$ select name, status::text, repository_id, listed_at, verified_at from public.projects
     where id = 'f2300000-0000-4000-8000-000000000040' $$,
  $$ values ('Updated draft'::text, 'incubating'::text, null::uuid, null::timestamptz, null::timestamptz) $$,
  'Even with complete evidence a draft remains private and in incubation'
);

select * from finish();
rollback;
