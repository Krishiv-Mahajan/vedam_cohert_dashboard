begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users(id,email) values
 ('37000000-0000-0000-0000-000000000001','roster-gov1@example.test'),
 ('37000000-0000-0000-0000-000000000002','roster-gov2@example.test'),
 ('37000000-0000-0000-0000-000000000003','roster-lead@example.test');
insert into public.cohorts(id,code,name,intake_number,eligible_academic_years)
 values ('37100000-0000-0000-0000-000000000001','ROSTER37','Roster test',937,array[1]::smallint[]);
insert into public.role_grants(user_id,role,scope_type,scope_id,reason,requested_by,status,decided_by,decided_at) values
 ('37000000-0000-0000-0000-000000000001','governance','global',null,'Test','37000000-0000-0000-0000-000000000003','active','37000000-0000-0000-0000-000000000002',now()),
 ('37000000-0000-0000-0000-000000000002','governance','global',null,'Test','37000000-0000-0000-0000-000000000003','active','37000000-0000-0000-0000-000000000001',now()),
 ('37000000-0000-0000-0000-000000000003','curriculum_lead','cohort','37100000-0000-0000-0000-000000000001','Test','37000000-0000-0000-0000-000000000001','active','37000000-0000-0000-0000-000000000002',now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"37000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$select public.stage_programme_import('37100000-0000-0000-0000-000000000001','admissions_roster','test.csv',repeat('a',64),'[]','{}')$$,'42501',null,'curriculum lead cannot stage confidential roster');
set local request.jwt.claims = '{"sub":"37000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.stage_programme_import('37100000-0000-0000-0000-000000000001','admissions_roster','test.csv',repeat('a',64),'[{"source_key":"one@example.test","action":"create","payload":{"email":"one@example.test","academic_year":2}}]','{}')$$,'22023',null,'ineligible year rejected');
select throws_ok($$select public.stage_programme_import('37100000-0000-0000-0000-000000000001','admissions_roster','test.csv',repeat('a',64),'[{"source_key":"one@example.test","action":"create","payload":{"email":"one@example.test","academic_year":1,"role":"governance"}}]','{}')$$,'22023',null,'unexpected role field rejected');
select lives_ok($$select public.stage_programme_import('37100000-0000-0000-0000-000000000001','admissions_roster','test.csv',repeat('a',64),'[{"source_key":"one@example.test","action":"create","payload":{"email":"ONE@example.test","academic_year":1}}]','{"totalRows":1}')$$,'valid roster stages');
select is((select count(*) from public.allowed_students where email='one@example.test'),0::bigint,'staging does not authorize admissions');
select throws_ok($$select public.approve_import_job((select id from public.import_jobs where source_reference='test.csv'))$$,'42501',null,'requester cannot approve own roster');
reset role;
select set_config('test.roster_job',(select id::text from public.import_jobs where source_reference='test.csv'),true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"37000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*) from public.import_jobs where id=current_setting('test.roster_job')::uuid),0::bigint,'curriculum lead cannot read job');
select is((select count(*) from public.import_job_rows where job_id=current_setting('test.roster_job')::uuid),0::bigint,'curriculum lead cannot read email payload');
select throws_ok($$select public.approve_import_job(current_setting('test.roster_job')::uuid)$$,'42501',null,'curriculum lead cannot approve roster');
set local request.jwt.claims = '{"sub":"37000000-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$select public.approve_import_job(current_setting('test.roster_job')::uuid)$$,'independent governance approval');
select lives_ok($$select public.execute_import_job(current_setting('test.roster_job')::uuid)$$,'approved roster executes');
select is((select count(*) from public.allowed_students where email='one@example.test' and cohort_id='37100000-0000-0000-0000-000000000001'),1::bigint,'approved entry is added and normalized');
select is((select status::text from public.import_jobs where id=current_setting('test.roster_job')::uuid),'completed','job completes');
select is((select count(*) from public.cohort_memberships where cohort_id='37100000-0000-0000-0000-000000000001'),0::bigint,'roster import does not fabricate membership');
select throws_ok($$insert into public.import_jobs(import_type,source_reference,cohort_id,requested_by) values ('admissions_roster','bypass','37100000-0000-0000-0000-000000000001','37000000-0000-0000-0000-000000000002')$$,'42501',null,'direct roster job insertion cannot bypass staging');
select lives_ok($$select public.stage_programme_import('37100000-0000-0000-0000-000000000001','admissions_roster','retry.csv',repeat('b',64),'[{"source_key":"one@example.test","action":"update","payload":{"email":"one@example.test","academic_year":1}}]','{}')$$,'same roster assignment can be imported again');
set local request.jwt.claims = '{"sub":"37000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.approve_import_job((select id from public.import_jobs where source_reference='retry.csv'))$$,'retry requires independent approval');
select lives_ok($$select public.execute_import_job((select id from public.import_jobs where source_reference='retry.csv'))$$,'reimport completes');
select is((select count(*) from public.allowed_students where email='one@example.test'),1::bigint,'reimport preserves one roster row');
reset role;
select * from finish();
rollback;
