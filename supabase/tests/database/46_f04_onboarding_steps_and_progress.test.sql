-- pgTAP tests for F04 onboarding_steps and onboarding_step_completions
begin;

select plan(7);

select has_table('public', 'onboarding_steps', 'public.onboarding_steps exists');
select has_table('public', 'onboarding_step_completions', 'public.onboarding_step_completions exists');

select ok(
  (select count(*) >= 8 from public.onboarding_steps where cohort_id is null and is_active = true),
  'Default 8 baseline onboarding steps are seeded'
);

select has_function(
  'public',
  'create_onboarding_step',
  array['uuid', 'text', 'text', 'text', 'text', 'boolean', 'integer', 'text'],
  'create_onboarding_step RPC exists'
);

select has_function(
  'public',
  'update_onboarding_step',
  array['uuid', 'text', 'text', 'text', 'text', 'boolean', 'integer', 'boolean', 'text'],
  'update_onboarding_step RPC exists'
);

select has_function(
  'public',
  'toggle_onboarding_step_completion',
  array['uuid', 'uuid', 'boolean'],
  'toggle_onboarding_step_completion RPC exists'
);

select ok(
  (select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'onboarding_steps')
  and (select relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = 'onboarding_step_completions'),
  'RLS is enabled on onboarding_steps and onboarding_step_completions'
);

select * from finish();
rollback;
