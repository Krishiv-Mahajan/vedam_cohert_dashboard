begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Fixtures: two governance users (requester & approver), one curriculum_lead, one ordinary student
insert into auth.users(id, email) values
  ('40000000-0000-0000-0000-000000000001', 'f33-requester@example.test'),
  ('40000000-0000-0000-0000-000000000002', 'f33-approver@example.test'),
  ('40000000-0000-0000-0000-000000000003', 'f33-student@example.test');

insert into public.cohorts(id, code, name, intake_number, eligible_academic_years) values
  ('40100000-0000-0000-0000-000000000001', 'F33MS', 'F33 Missions & Speakers QA', 990, array[1]::smallint[]);

insert into public.cohort_days(cohort_id, day_number, title, planned_minutes) values
  ('40100000-0000-0000-0000-000000000001', 1, 'Day 1', 120),
  ('40100000-0000-0000-0000-000000000001', 2, 'Day 2', 120);

insert into public.sessions(id, cohort_id, code, sequence, day_number, title, status) values
  ('40200000-0000-0000-0000-000000000001', '40100000-0000-0000-0000-000000000001', 'S01', 1, 1, 'Session One', 'draft');

insert into public.role_grants(user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
  ('40000000-0000-0000-0000-000000000001', 'curriculum_lead', 'cohort', '40100000-0000-0000-0000-000000000001', 'F33 test', '40000000-0000-0000-0000-000000000003', 'active', '40000000-0000-0000-0000-000000000002', now()),
  ('40000000-0000-0000-0000-000000000002', 'governance', 'global', null, 'F33 test', '40000000-0000-0000-0000-000000000003', 'active', '40000000-0000-0000-0000-000000000001', now());

-- Unauthorized student cannot stage missions or speakers
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.stage_programme_import('40100000-0000-0000-0000-000000000001','missions','unauth',repeat('a',64),'[{"source_key":"M01","action":"create","payload":{"code":"M01","day_number":1,"title":"Nope"}}]','{}')$$,
  '42501', null, 'ordinary student cannot stage missions import'
);
select throws_ok(
  $$select public.stage_programme_import('40100000-0000-0000-0000-000000000001','speakers','unauth',repeat('a',64),'[{"source_key":"S01:ada","action":"create","payload":{"session_code":"S01","display_name":"Ada","kind":"external"}}]','{}')$$,
  '42501', null, 'ordinary student cannot stage speakers import'
);

-- 1. Stage, approve, and execute a missions import (creates mission + draft version 1)
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config(
  'test.m_job1',
  public.stage_programme_import(
    '40100000-0000-0000-0000-000000000001',
    'missions',
    'missions_batch_1.csv',
    repeat('1', 64),
    '[{"source_key":"M01","action":"create","payload":{"code":"M01","day_number":1,"session_code":"S01","kind":"required","title":"Setup Git","objective":"Verify git","evidence_requirements":"Commit hash","difficulty":"foundation","estimated_minutes":45}}]',
    '{}'
  )::text,
  true
);
select is(
  (select status::text from public.import_jobs where id = current_setting('test.m_job1')::uuid),
  'validated',
  'missions import stages to validated'
);
select throws_ok(
  $$select public.approve_import_job(current_setting('test.m_job1')::uuid)$$,
  '42501', null,
  'requester cannot self-approve missions import'
);

set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok(
  $$select public.approve_import_job(current_setting('test.m_job1')::uuid)$$,
  'governance approves missions import independently'
);
select lives_ok(
  $$select public.execute_import_job(current_setting('test.m_job1')::uuid)$$,
  'missions import executes cleanly'
);
select is(
  (select count(*) from public.missions where cohort_id = '40100000-0000-0000-0000-000000000001' and code = 'M01'),
  1::bigint,
  'mission M01 created'
);
select is(
  (select mv.status::text from public.mission_versions mv join public.missions m on m.id = mv.mission_id where m.cohort_id = '40100000-0000-0000-0000-000000000001' and m.code = 'M01'),
  'draft',
  'imported mission version stays in draft'
);

-- 2. Re-importing draft M01 updates the existing draft version idempotently
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config(
  'test.m_job2',
  public.stage_programme_import(
    '40100000-0000-0000-0000-000000000001',
    'missions',
    'missions_batch_2.csv',
    repeat('2', 64),
    '[{"source_key":"M01","action":"update","payload":{"code":"M01","day_number":2,"kind":"required","title":"Setup Git & SSH","difficulty":"standard","estimated_minutes":60}}]',
    '{}'
  )::text,
  true
);
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.approve_import_job(current_setting('test.m_job2')::uuid);
select public.execute_import_job(current_setting('test.m_job2')::uuid);
select is(
  (select mv.title from public.mission_versions mv join public.missions m on m.id = mv.mission_id where m.cohort_id = '40100000-0000-0000-0000-000000000001' and m.code = 'M01'),
  'Setup Git & SSH',
  're-importing draft mission updates draft version idempotently'
);
select is(
  (select count(*) from public.mission_versions mv join public.missions m on m.id = mv.mission_id where m.cohort_id = '40100000-0000-0000-0000-000000000001' and m.code = 'M01'),
  1::bigint,
  're-importing draft mission does not duplicate mission_versions'
);

-- 3. Execution refuses to overwrite a published mission version (staging/approval race)
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config(
  'test.m_job3',
  public.stage_programme_import(
    '40100000-0000-0000-0000-000000000001',
    'missions',
    'missions_race.csv',
    repeat('3', 64),
    '[{"source_key":"M01","action":"update","payload":{"code":"M01","day_number":2,"kind":"required","title":"Should Not Overwrite","difficulty":"standard"}}]',
    '{}'
  )::text,
  true
);
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.approve_import_job(current_setting('test.m_job3')::uuid);
reset role;
update public.mission_versions
set status = 'published',
    objective = 'Published objective',
    evidence_requirements = 'Published evidence',
    published_by = '40000000-0000-0000-0000-000000000002',
    published_at = now()
where mission_id = (select id from public.missions where cohort_id = '40100000-0000-0000-0000-000000000001' and code = 'M01');
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.execute_import_job(current_setting('test.m_job3')::uuid);
select is(
  (select status::text from public.import_jobs where id = current_setting('test.m_job3')::uuid),
  'partially_failed',
  'published mission conflict marks job partially_failed for reconciliation'
);

-- 4. Stage, approve, and execute a speakers import (proposed only) + confirmed protection + resumable retry
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config(
  'test.s_job1',
  public.stage_programme_import(
    '40100000-0000-0000-0000-000000000001',
    'speakers',
    'speakers_batch_1.csv',
    repeat('4', 64),
    '[{"source_key":"S01:ada lovelace","action":"create","payload":{"session_code":"S01","display_name":"Ada Lovelace","kind":"external","status":"proposed","public_bio":"Systems engineer","is_backup":false}},{"source_key":"S01:grace hopper","action":"create","payload":{"session_code":"S01","display_name":"Grace Hopper","kind":"internal","status":"proposed","is_backup":true}}]',
    '{}'
  )::text,
  true
);
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.approve_import_job(current_setting('test.s_job1')::uuid);
select lives_ok(
  $$select public.execute_import_job(current_setting('test.s_job1')::uuid)$$,
  'speakers import executes cleanly'
);
select is(
  (select count(*) from public.session_speakers where session_id = '40200000-0000-0000-0000-000000000001' and status = 'proposed'),
  2::bigint,
  'both imported speakers created with proposed status'
);

-- Confirm Ada, then test execution refuses to overwrite confirmed speaker while applying second row (resumable checkpoint)
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config(
  'test.s_job2',
  public.stage_programme_import(
    '40100000-0000-0000-0000-000000000001',
    'speakers',
    'speakers_race.csv',
    repeat('5', 64),
    '[{"source_key":"S01:ada lovelace","action":"update","payload":{"session_code":"S01","display_name":"Ada Lovelace","kind":"external","status":"proposed","public_bio":"Should fail"}},{"source_key":"S01:grace hopper","action":"update","payload":{"session_code":"S01","display_name":"Grace Hopper","kind":"internal","status":"proposed","public_bio":"Updated bio","is_backup":false}}]',
    '{}'
  )::text,
  true
);
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select public.approve_import_job(current_setting('test.s_job2')::uuid);
reset role;
update public.session_speakers
set status = 'confirmed',
    confirmed_by = '40000000-0000-0000-0000-000000000002',
    confirmed_at = now()
where session_id = '40200000-0000-0000-0000-000000000001'
  and lower(display_name) = 'ada lovelace';
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select set_config(
  'test.s_res1',
  public.execute_import_job(current_setting('test.s_job2')::uuid)::text,
  true
);
select is(
  (current_setting('test.s_res1')::jsonb->>'applied')::integer,
  1,
  'resumable batch applied non-confirmed speaker row'
);
select is(
  (current_setting('test.s_res1')::jsonb->>'failed')::integer,
  1,
  'resumable batch failed confirmed speaker row'
);
select is(
  (select public_bio from public.session_speakers where session_id = '40200000-0000-0000-0000-000000000001' and lower(display_name) = 'ada lovelace'),
  'Systems engineer',
  'confirmed speaker bio preserved untouched'
);
select is(
  (select public_bio from public.session_speakers where session_id = '40200000-0000-0000-0000-000000000001' and lower(display_name) = 'grace hopper'),
  'Updated bio',
  'proposed speaker bio updated idempotently'
);

-- Resume partially_failed job after marking failed row skipped; previously_applied must be preserved
reset role;
update public.import_job_rows
set action = 'skip'
where job_id = current_setting('test.s_job2')::uuid and status = 'failed';
set local role authenticated;
set local request.jwt.claims = '{"sub":"40000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(
  ((public.execute_import_job(current_setting('test.s_job2')::uuid))->>'previously_applied')::integer,
  1,
  'resumed execution preserves previously_applied count from checkpoint'
);

select * from finish();
rollback;
