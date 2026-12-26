begin;
create extension if not exists pgtap with schema extensions;
select plan(11);
insert into auth.users (id,email) values
 ('35000000-0000-0000-0000-000000000001','config-admin@example.test'),
 ('35000000-0000-0000-0000-000000000002','config-governor@example.test'),
 ('35000000-0000-0000-0000-000000000003','config-student@example.test');
insert into public.role_grants (user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at) values
 ('35000000-0000-0000-0000-000000000001','platform_admin','global','Synthetic config test','35000000-0000-0000-0000-000000000002','active','35000000-0000-0000-0000-000000000003',now()),
 ('35000000-0000-0000-0000-000000000002','governance','global','Synthetic config test','35000000-0000-0000-0000-000000000001','active','35000000-0000-0000-0000-000000000003',now());
set local role anon;
select throws_ok($$select public.update_system_setting('app.session_policy','{"timeout_minutes":90}')$$,'42501',null,'anonymous cannot change configuration');
set local role authenticated;
set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.update_system_setting('app.session_policy','{"timeout_minutes":90}')$$,'42501',null,'governance has no technical write privilege');
set local request.jwt.claims = '{"sub":"35000000-0000-0000-0000-000000000001","role":"authenticated"}';
select throws_ok($$select public.update_system_setting('app.missing','{}')$$,'55000',null,'missing setting never reports success');
select throws_ok($$select public.update_system_setting('app.session_policy','{"timeout_minutes":"90"}')$$,'23514',null,'numeric strings rejected at database boundary');
select throws_ok($$select public.update_system_setting('app.session_policy','{"timeout_minutes":1}')$$,'23514',null,'out-of-range configuration rejected');
select throws_ok($$select public.update_system_setting('integrations.email_gateway_config','{"rate_limit_per_hour":100,"d09_gate_enforced":false}')$$,'23514',null,'technical setting cannot disable policy gate');
select throws_ok($$select public.update_system_setting('app.session_policy','{"timeout_minutes":90,"nested":[{"password":"hidden"}]}')$$,'23514',null,'nested secret fields rejected');
select is((select value->>'timeout_minutes' from public.system_settings where key='app.session_policy'),'120','failed updates preserve last configuration');
select lives_ok($$select public.update_system_setting('app.session_policy','{"timeout_minutes":90}','Updated synthetic session settings')$$,'authorized configuration command succeeds');
select is((select value->>'timeout_minutes' from public.system_settings where key='app.session_policy'),'90','valid configuration is persisted');
reset role;
select is((select count(*) from public.system_setting_revisions where setting_key='app.session_policy' and changed_by='35000000-0000-0000-0000-000000000001'),1::bigint,'one committed revision records actor');
select * from finish();
rollback;
