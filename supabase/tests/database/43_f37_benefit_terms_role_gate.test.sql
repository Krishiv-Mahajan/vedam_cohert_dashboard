begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('43000000-0000-4000-8000-000000000001', 'f252-admin@example.test'),
  ('43000000-0000-4000-8000-000000000002', 'f252-gov@example.test'),
  ('43000000-0000-4000-8000-000000000003', 'f252-student@example.test');

insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
  ('43000000-0000-4000-8000-000000000001', 'platform_admin', 'global', 'F252 test', '43000000-0000-4000-8000-000000000003', 'active', '43000000-0000-4000-8000-000000000002', now()),
  ('43000000-0000-4000-8000-000000000002', 'governance', 'global', 'F252 test', '43000000-0000-4000-8000-000000000003', 'active', '43000000-0000-4000-8000-000000000001', now());

insert into public.reward_items (id, name, description, kind, status, created_by) values
  ('43100000-0000-4000-8000-000000000001', 'F252 Summit Pass', 'Test benefit', 'benefit', 'proposed', '43000000-0000-4000-8000-000000000001');

set local role authenticated;

-- 1. Student cannot draft offer terms
set local request.jwt.claims = '{"sub":"43000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.draft_benefit_offer_terms('43200000-0000-4000-8000-000000000001','43100000-0000-4000-8000-000000000001',24,'Desk','Before issue','Non-transferable')$$,
  '42501', null, 'student cannot draft benefit offer terms'
);

-- 2. platform_admin can draft offer terms
set local request.jwt.claims = '{"sub":"43000000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$select public.draft_benefit_offer_terms('43200000-0000-4000-8000-000000000001','43100000-0000-4000-8000-000000000001',24,'Desk','Before issue','Non-transferable')$$,
  'platform_admin can draft benefit offer terms'
);

-- 3. platform_admin cannot self-approve their own draft
select throws_ok(
  $$select public.approve_benefit_offer_terms('43200000-0000-4000-8000-000000000001',
    (select jsonb_build_object('item_id',benefit_item_id,'version',version_number,'hold',hold_duration::text,'collection',collection_window,'cancellation',cancellation_terms,'exchange',exchange_rules)
     from public.reward_offer_terms where id='43200000-0000-4000-8000-000000000001'))$$,
  '42501', 'An independent reviewer is required', 'platform_admin cannot self-approve own draft'
);

-- 4. governance independently approves platform_admin draft
set local request.jwt.claims = '{"sub":"43000000-0000-4000-8000-000000000002","role":"authenticated"}';
select lives_ok(
  $$select public.approve_benefit_offer_terms('43200000-0000-4000-8000-000000000001',
    (select jsonb_build_object('item_id',benefit_item_id,'version',version_number,'hold',hold_duration::text,'collection',collection_window,'cancellation',cancellation_terms,'exchange',exchange_rules)
     from public.reward_offer_terms where id='43200000-0000-4000-8000-000000000001'))$$,
  'governance independently approves platform_admin draft'
);

-- 5. governance can draft offer terms
select lives_ok(
  $$select public.draft_benefit_offer_terms('43200000-0000-4000-8000-000000000002','43100000-0000-4000-8000-000000000001',48,'Email','Before delivery','Non-transferable')$$,
  'governance can draft benefit offer terms'
);

-- 6. platform_admin independently approves governance draft
set local request.jwt.claims = '{"sub":"43000000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$select public.approve_benefit_offer_terms('43200000-0000-4000-8000-000000000002',
    (select jsonb_build_object('item_id',benefit_item_id,'version',version_number,'hold',hold_duration::text,'collection',collection_window,'cancellation',cancellation_terms,'exchange',exchange_rules)
     from public.reward_offer_terms where id='43200000-0000-4000-8000-000000000002'))$$,
  'platform_admin independently approves governance draft'
);

select * from finish();
rollback;
