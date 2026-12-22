begin;
create extension if not exists pgtap with schema extensions;
select plan(16);
insert into auth.users(id,email) values
 ('36000000-0000-0000-0000-000000000001','importer@example.test'),
 ('36000000-0000-0000-0000-000000000002','import-approver@example.test'),
 ('36000000-0000-0000-0000-000000000003','import-student@example.test');
insert into public.cohorts(id,code,name,intake_number,eligible_academic_years) values
 ('36100000-0000-0000-0000-000000000001','IMPORTQA','Synthetic import',994,array[1]::smallint[]);
insert into public.role_grants(user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at) values
 ('36000000-0000-0000-0000-000000000001','governance','global','Synthetic import test','36000000-0000-0000-0000-000000000003','active','36000000-0000-0000-0000-000000000002',now()),
 ('36000000-0000-0000-0000-000000000002','governance','global','Synthetic import test','36000000-0000-0000-0000-000000000003','active','36000000-0000-0000-0000-000000000001',now());
set local role anon;
select throws_ok($$select public.stage_programme_import('36100000-0000-0000-0000-000000000001','cohort_days','test',repeat('a',64),'[]','{}')$$,'42501',null,'anonymous cannot stage');
set local role authenticated;
set local request.jwt.claims = '{"sub":"36000000-0000-0000-0000-000000000003","role":"authenticated"}';
select throws_ok($$select public.stage_programme_import('36100000-0000-0000-0000-000000000001','cohort_days','test',repeat('a',64),'[]','{}')$$,'42501',null,'ordinary user cannot stage');
set local request.jwt.claims = '{"sub":"36000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.stage_programme_import('36100000-0000-0000-0000-000000000001','missions','test',repeat('a',64),'[]','{}')$$,'55000',null,'unsupported planning contract fails closed');
select throws_ok($$select public.stage_programme_import('36100000-0000-0000-0000-000000000001','cohort_days','test',repeat('a',64),'[]','{}')$$,'22023',null,'empty import rejected');
select throws_ok($$select public.stage_programme_import('36100000-0000-0000-0000-000000000001','cohort_days','test',repeat('a',64),'[{"source_key":"1","action":"create","payload":{"day_number":1,"title":"First"}},{"source_key":"1","action":"create","payload":{"day_number":1,"title":"Duplicate"}}]','{}')$$,'22023',null,'duplicate source fails atomically after first staged row');
select is((select count(*) from public.import_jobs where cohort_id='36100000-0000-0000-0000-000000000001'),0::bigint,'failed staging leaves no partial parent job');
select throws_ok($$select public.stage_programme_import('36100000-0000-0000-0000-000000000001','cohort_days','test',repeat('a',64),'[{"source_key":"1","action":"create","payload":{"day_number":1,"title":"First","role":"governance"}}]','{}')$$,'22023',null,'unknown fields cannot be staged');
select set_config('test.import_job',public.stage_programme_import('36100000-0000-0000-0000-000000000001','cohort_days','synthetic',repeat('b',64),'[{"source_key":"1","action":"create","payload":{"day_number":1,"title":"First","planned_minutes":120}}]','{}')::text,true);
select is((select status::text from public.import_jobs where id=current_setting('test.import_job')::uuid),'validated','complete staging returns validated job');
select throws_ok($$select public.approve_import_job(current_setting('test.import_job')::uuid)$$,'42501',null,'requester cannot self-approve');
set local request.jwt.claims = '{"sub":"36000000-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$select public.approve_import_job(current_setting('test.import_job')::uuid)$$,'independent authorized approval succeeds');
select lives_ok($$select public.execute_import_job(current_setting('test.import_job')::uuid)$$,'approved staged day executes');
select is((select count(*) from public.cohort_days where cohort_id='36100000-0000-0000-0000-000000000001'),1::bigint,'one planned day exists');
-- Stage a draft session, then publish its source record before execution.
set local request.jwt.claims = '{"sub":"36000000-0000-0000-0000-000000000001","role":"authenticated"}';
select set_config('test.session_job',public.stage_programme_import('36100000-0000-0000-0000-000000000001','sessions','synthetic sessions',repeat('c',64),'[{"source_key":"S01","action":"create","payload":{"code":"S01","sequence":1,"day_number":1,"title":"Imported draft","status":"draft","audience":"cohort"}}]','{}')::text,true);
set local request.jwt.claims = '{"sub":"36000000-0000-0000-0000-000000000002","role":"authenticated"}';
select lives_ok($$select public.approve_import_job(current_setting('test.session_job')::uuid)$$,'draft sessions can be independently approved');
reset role;
insert into public.sessions(cohort_id,code,sequence,day_number,title,status,published_at)
values('36100000-0000-0000-0000-000000000001','S01',1,1,'Preserved source session','draft',now());
set local role authenticated;
select lives_ok($$select public.execute_import_job(current_setting('test.session_job')::uuid)$$,'publication race is recorded as resumable failed row');
select is((select title from public.sessions where cohort_id='36100000-0000-0000-0000-000000000001' and code='S01'),'Preserved source session','execution cannot overwrite published session');
select is((select status::text from public.import_jobs where id=current_setting('test.session_job')::uuid),'partially_failed','blocked session execution remains reconcilable');
select * from finish();
rollback;
