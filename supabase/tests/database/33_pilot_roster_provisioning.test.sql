begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
insert into auth.users (id, email, email_confirmed_at) values
 ('34000000-0000-0000-0000-000000000001','pilot@example.test',now()),
 ('34000000-0000-0000-0000-000000000002','unlisted@example.test',now()),
 ('34000000-0000-0000-0000-000000000003','unverified@example.test',now()),
 ('34000000-0000-0000-0000-000000000004','governor@example.test',now()),
 ('34000000-0000-0000-0000-000000000005','password@example.test',now());
insert into auth.identities (id, user_id, provider_id, provider, identity_data) values
 (gen_random_uuid(),'34000000-0000-0000-0000-000000000001','pilot-google','google','{"sub":"pilot-google","email":"PILOT@example.test","email_verified":true}'),
 (gen_random_uuid(),'34000000-0000-0000-0000-000000000002','unlisted-google','google','{"sub":"unlisted-google","email":"unlisted@example.test","email_verified":true}'),
 (gen_random_uuid(),'34000000-0000-0000-0000-000000000003','unverified-google','google','{"sub":"unverified-google","email":"unverified@example.test","email_verified":false}');
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years, status) values
 ('34100000-0000-0000-0000-000000000001','PILOT1','Synthetic pilot',993,array[1]::smallint[],'scheduled');
insert into public.allowed_students (email, academic_year, cohort_id) values
 ('pilot@example.test',1,'34100000-0000-0000-0000-000000000001'),
 ('unverified@example.test',1,'34100000-0000-0000-0000-000000000001'),
 ('password@example.test',1,'34100000-0000-0000-0000-000000000001');
insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
 ('34000000-0000-0000-0000-000000000004','governance','global','Synthetic roster operator','34000000-0000-0000-0000-000000000002','active','34000000-0000-0000-0000-000000000003',now());
set local role anon;
select throws_ok($$select public.provision_roster_membership()$$,'42501',null,'anonymous cannot provision');
set local role authenticated;
set local request.jwt.claims = '{"sub":"34000000-0000-0000-0000-000000000002","role":"authenticated","email":"pilot@example.test"}';
select is(public.provision_roster_membership(),null::uuid,'forged JWT email cannot match another Google identity');
set local request.jwt.claims = '{"sub":"34000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is(public.provision_roster_membership(),null::uuid,'unverified Google email is not accepted');
set local request.jwt.claims = '{"sub":"34000000-0000-0000-0000-000000000005","role":"authenticated","email":"password@example.test"}';
select is(public.provision_roster_membership(),null::uuid,'non-Google identity cannot claim roster');
set local request.jwt.claims = '{"sub":"34000000-0000-0000-0000-000000000001","role":"authenticated","email":"pilot@example.test"}';
select lives_ok($$select public.provision_roster_membership()$$,'verified Google roster entry provisions directly');
select is((select count(*) from public.cohort_memberships),1::bigint,'one own membership exists');
select is((select application_id from public.cohort_memberships),null::uuid,'no application fabricated');
select ok((select roster_entry_id is not null from public.cohort_memberships),'membership has explicit roster provenance');
select is((select count(*) from public.applications),0::bigint,'no application created');
select is(public.provision_roster_membership(),(select id from public.cohort_memberships),'retry returns existing membership');
select is((select count(*) from public.cohort_memberships),1::bigint,'retry does not duplicate enrolment');
reset role;
select is((select count(*) from public.audit_events where action='membership.roster_provisioned'),1::bigint,'exactly one provisioning audit event');
select is((select actor_id from public.membership_status_events where membership_id=(select id from public.cohort_memberships where user_id='34000000-0000-0000-0000-000000000001')),'34000000-0000-0000-0000-000000000001'::uuid,'status event records actor');
set local role authenticated;
set local request.jwt.claims = '{"sub":"34000000-0000-0000-0000-000000000004","role":"authenticated"}';
select throws_ok($$select public.upsert_allowed_student('pilot@example.test',2::smallint,'34100000-0000-0000-0000-000000000001')$$,'42501',null,'claimed roster assignment cannot be rewritten');
reset role;
update public.cohort_memberships set status='withdrawn' where user_id='34000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"34000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.provision_roster_membership()$$,'retry on withdrawn membership is safe');
reset role;
select is((select status::text from public.cohort_memberships where user_id='34000000-0000-0000-0000-000000000001'),'withdrawn','retry does not reactivate withdrawal');
select throws_ok($$update public.cohort_memberships set roster_entry_id=null where user_id='34000000-0000-0000-0000-000000000001'$$,'42501',null,'roster provenance is immutable');
select is((select value->>'enabled' from public.system_settings where key='features.application_submission'),'false','application submission remains disabled');
-- Roster status, cohort assignment and eligibility must all be authoritative.
insert into public.allowed_students (email, academic_year, cohort_id, is_active)
values ('unlisted@example.test',1,'34100000-0000-0000-0000-000000000001',false);
set local role authenticated;
set local request.jwt.claims = '{"sub":"34000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is(public.provision_roster_membership(),null::uuid,'inactive roster cannot provision');
reset role;
update public.allowed_students set is_active=true, cohort_id=null where email='unlisted@example.test';
set local role authenticated;
select is(public.provision_roster_membership(),null::uuid,'unassigned roster waits for explicit cohort');
reset role;
update public.allowed_students set cohort_id='34100000-0000-0000-0000-000000000001', academic_year=2 where email='unlisted@example.test';
set local role authenticated;
select throws_ok($$select public.provision_roster_membership()$$,'55000',null,'later-cohort eligibility cannot be bypassed');
reset role;
update public.allowed_students set academic_year=1 where email='unlisted@example.test';
-- Simulate an email being reassigned to a different Auth identity after first use.
update auth.users set email='renamed@example.test' where id='34000000-0000-0000-0000-000000000001';
update auth.users set email='pilot@example.test' where id='34000000-0000-0000-0000-000000000002';
update auth.identities set identity_data=identity_data || '{"email":"pilot@example.test"}'::jsonb where user_id='34000000-0000-0000-0000-000000000002';
set local role authenticated;
select throws_ok($$select public.provision_roster_membership()$$,'42501',null,'reassigned Google email cannot claim another member history');
reset role;
select throws_ok($$insert into public.cohort_memberships (cohort_id,user_id,academic_year) values ('34100000-0000-0000-0000-000000000001','34000000-0000-0000-0000-000000000002',1)$$,'23514',null,'application-free memberships require roster provenance');
update public.cohorts set status='draft' where id='34100000-0000-0000-0000-000000000001';
set local role authenticated;
select throws_ok($$select public.provision_roster_membership()$$,'55000',null,'draft cohort is not provisioned');
reset role;
select * from finish();
rollback;
