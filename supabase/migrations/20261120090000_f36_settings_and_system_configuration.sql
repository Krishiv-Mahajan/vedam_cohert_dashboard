-- ===========================================================================
-- F36 Manage Personal and System Settings Hardening Migration
--
-- Invariants:
-- 1. System settings contain non-secret configuration only. Secret tokens,
--    private keys, and credentials are strictly forbidden.
-- 2. Changes to system settings are automatically recorded in system_setting_revisions
--    (with previous_value, new_value, changed_by) and public.audit_events.
-- 3. Only platform administrators can modify system settings.
-- 4. Governance and platform administrators can inspect system settings and revisions.
-- 5. Standard non-secret configuration keys seeded with safe defaults.
-- ===========================================================================

-- 0. Fix guard_external_channel to prevent dynamic trigger record evaluation errors
create or replace function private.guard_external_channel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'notification_deliveries' then
    if new.channel <> 'in_app' then
      perform private.assert_decision_resolved('D09');
    end if;
  elsif tg_table_name = 'notification_preferences' then
    if new.email_enabled then
      perform private.assert_decision_resolved('D09');
    end if;
  end if;
  return new;
end;
$$;

-- 1. Check constraint preventing secrets in system_settings jsonb values
alter table public.system_settings
  add constraint system_settings_value_no_secrets_check
  check (value::text !~* '(service_role|bearer\s+[a-z0-9_-]{20,}|BEGIN (RSA|OPENSSH|EC) PRIVATE KEY)');

-- 2. Automatic updated_at trigger for system_settings
create trigger system_settings_set_updated_at
before update on public.system_settings
for each row execute function private.set_updated_at();

-- 3. Audit trail integration: record system_settings mutations in public.audit_events
create trigger system_settings_audit
after insert or update on public.system_settings
for each row execute function private.audit_row_change();

-- 4. Governance read access to system settings and revisions
create policy "system settings: governance reads"
on public.system_settings for select to authenticated
using (private.has_role(array['governance']::public.app_role[]));

create policy "system setting revisions: governance reads"
on public.system_setting_revisions for select to authenticated
using (private.has_role(array['governance']::public.app_role[]));

-- 5. Helpful index on system_setting_revisions
create index if not exists system_setting_revisions_lookup_idx
  on public.system_setting_revisions (setting_key, created_at desc);

-- 6. Seed standard non-secret system settings
insert into public.system_settings (key, value, description)
values
  (
    'app.maintenance_mode',
    '{"enabled": false, "notice": "System is undergoing scheduled maintenance. Please check back shortly."}'::jsonb,
    'Controls platform maintenance mode banner and student mutation access.'
  ),
  (
    'app.session_policy',
    '{"timeout_minutes": 120, "max_concurrent_sessions": 5, "require_mfa_for_staff": false}'::jsonb,
    'Session inactivity limits and staff multi-factor authentication policies.'
  ),
  (
    'features.public_registration_open',
    '{"enabled": true, "max_applicants_per_cohort": 500, "waitlist_overflow": true}'::jsonb,
    'Master toggle for public admissions intake and application processing.'
  ),
  (
    'features.showcase_public_visibility',
    '{"enabled": true, "require_manual_review": true, "anonymous_browsing": true}'::jsonb,
    'Controls public showcase exposure and portfolio discovery rules.'
  ),
  (
    'integrations.github_api_config',
    '{"rate_limit_buffer": 500, "webhook_timeout_seconds": 15, "mock_mode": false}'::jsonb,
    'GitHub REST/GraphQL API consumption parameters and rate limit safety threshold.'
  ),
  (
    'integrations.email_gateway_config',
    '{"provider": "mock_smtp", "rate_limit_per_hour": 100, "d09_gate_enforced": true}'::jsonb,
    'Notification delivery gateway configuration. External delivery gated by Decision D09.'
  ),
  (
    'notifications.digest_policy',
    '{"enabled": true, "frequency_hours": 24, "batch_size": 50}'::jsonb,
    'In-app digest generation frequency and batching parameters.'
  )
on conflict (key) do nothing;
