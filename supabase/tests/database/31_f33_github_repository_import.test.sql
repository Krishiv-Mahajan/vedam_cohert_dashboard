-- F33 GitHub repository import. Fixtures exist only within this rollback transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- FIXTURE ONLY. Rollback transaction or disposable database; never a seed.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'gov1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'gov2@test.local'),
  ('00000000-0000-0000-0000-0000000000d1', 'verifier@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'student1@test.local')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
select u, r::public.app_role, 'global', false, 'fixture',
       '00000000-0000-0000-0000-0000000000a1', 'active',
       '00000000-0000-0000-0000-0000000000a2', now()
from (values
  ('00000000-0000-0000-0000-0000000000a1'::uuid, 'governance'),
  ('00000000-0000-0000-0000-0000000000d1'::uuid, 'verification_lead')
) g(u, r)
on conflict do nothing;

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('20000000-0000-0000-0000-000000000001', 'C01', 'Cohort 01', 1, array[1, 2]::smallint[])
on conflict (id) do nothing;

-- Jobs arrive approved: the approval path is the existing two-person import
-- approval and is covered by 08_f33_import_pipeline. What is new here is running
-- a GitHub repository import.
insert into public.import_jobs (id, import_type, source_reference, cohort_id, status, requested_by, approved_by, approved_at, preview) values
  ('50000000-0000-0000-0000-000000000001', 'github_repositories', 'Fixture repositories',
   '20000000-0000-0000-0000-000000000001', 'draft', '00000000-0000-0000-0000-0000000000d1',
   '00000000-0000-0000-0000-0000000000a2', now(), '{"create":2,"update":0,"conflict":0}'::jsonb),
  ('50000000-0000-0000-0000-000000000002', 'github_repositories', 'Fixture with one bad row',
   '20000000-0000-0000-0000-000000000001', 'draft', '00000000-0000-0000-0000-0000000000d1',
   '00000000-0000-0000-0000-0000000000a2', now(), '{"create":1,"update":0,"conflict":0}'::jsonb)
on conflict (id) do nothing;

insert into public.import_job_rows (job_id, row_number, source_key, action, payload) values
  ('50000000-0000-0000-0000-000000000001', 1, 'vedam/one', 'create',
   '{"github_repo_id":910000001,"full_name":"vedam/one","html_url":"https://github.com/vedam/one","is_archived":false}'::jsonb),
  ('50000000-0000-0000-0000-000000000001', 2, 'vedam/two', 'create',
   '{"github_repo_id":910000002,"full_name":"vedam/two","html_url":"https://github.com/vedam/two","is_archived":false}'::jsonb),
  ('50000000-0000-0000-0000-000000000002', 1, 'vedam/three', 'create',
   '{"github_repo_id":910000003,"full_name":"vedam/three","html_url":"https://github.com/vedam/three","is_archived":false}'::jsonb),
  ('50000000-0000-0000-0000-000000000002', 2, 'vedam/broken', 'create',
   '{"full_name":"vedam/broken"}'::jsonb)
on conflict do nothing;

-- Rows are staged while the job is a draft; approval then locks them.
update public.import_jobs
set status = 'approved'::public.import_status,
    approved_by = '00000000-0000-0000-0000-0000000000a2',
    approved_at = now()
where id in ('50000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000002');

-- Governance does not run a GitHub import: the gate is widened for this kind to
-- verification leads, not to everyone.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select throws_ok(
  $$select public.execute_github_repository_import('50000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'governance alone cannot run the GitHub import'
);

-- A member certainly cannot.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000b1", "role": "authenticated"}';
select throws_ok(
  $$select public.execute_github_repository_import('50000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'a member cannot run the GitHub import'
);

-- A verification lead runs it.
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';
select is(
  (public.execute_github_repository_import('50000000-0000-0000-0000-000000000001') ->> 'applied')::integer,
  2,
  'a verification lead runs the import and both rows apply'
);
select is(
  (select count(*)::integer from public.repositories where github_repo_id in (910000001, 910000002)),
  2,
  'the repositories are recorded'
);
select is(
  (select status::text from public.import_jobs where id = '50000000-0000-0000-0000-000000000001'),
  'completed',
  'the job completes'
);

-- Re-running applies nothing new and creates no duplicate repository.
select is(
  (public.execute_github_repository_import('50000000-0000-0000-0000-000000000001') ->> 'applied')::integer,
  0,
  'a re-run applies nothing'
);
select is(
  (select count(*)::integer from public.repositories where github_repo_id = 910000001),
  1,
  'a re-run does not duplicate a repository'
);

select is(
  (select (checkpoint->>'applied')::integer from public.import_jobs where id = '50000000-0000-0000-0000-000000000001'),
  2,
  'the checkpoint keeps the earlier run and a no-op re-run does not reset it'
);

-- A partial failure keeps the good row and reports the bad one.
select is(
  (public.execute_github_repository_import('50000000-0000-0000-0000-000000000002') ->> 'failed')::integer,
  1,
  'the row with no resolved identity fails'
);
select is(
  (select status::text from public.import_jobs where id = '50000000-0000-0000-0000-000000000002'),
  'partially_failed',
  'the job reports a partial failure'
);
select is(
  (select count(*)::integer from public.repositories where github_repo_id = 910000003),
  1,
  'the good row of a partial failure still applied'
);

-- Staging this import type is a verification lead's job; the pipeline's own
-- policies let governance draft any import, so this proves the restrictive one
-- holds for this kind.
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000a1", "role": "authenticated"}';
select throws_ok(
  $$ insert into public.import_jobs (import_type, source_reference, cohort_id, requested_by)
     values ('github_repositories', 'Governance attempt', '20000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'governance cannot stage a GitHub import'
);

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000d1", "role": "authenticated"}';
select lives_ok(
  $$ insert into public.import_jobs (import_type, source_reference, cohort_id, requested_by)
     values ('github_repositories', 'Verifier attempt', '20000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-0000000000d1') $$,
  'a verification lead can stage a GitHub import'
);
reset role;

select * from pgtap.finish();
rollback;
