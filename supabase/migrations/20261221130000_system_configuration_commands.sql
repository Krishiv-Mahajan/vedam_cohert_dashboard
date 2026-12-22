-- Validate configuration at the authorization boundary, including direct Data API writes.
create function private.configuration_has_secret(p_value jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare v_key text; v_child jsonb;
begin
  if jsonb_typeof(p_value) = 'object' then
    for v_key, v_child in select * from jsonb_each(p_value) loop
      if v_key ~* '(secret|password|token|private.?key|service.?role|api.?key|credential|authorization)'
         or private.configuration_has_secret(v_child) then return true; end if;
    end loop;
  elsif jsonb_typeof(p_value) = 'array' then
    for v_child in select * from jsonb_array_elements(p_value) loop
      if private.configuration_has_secret(v_child) then return true; end if;
    end loop;
  end if;
  return false;
end;
$$;
revoke all on function private.configuration_has_secret(jsonb) from public, anon, authenticated, service_role;

create function private.guard_system_configuration()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_fields text[]; v_field text; v_min numeric; v_max numeric;
begin
  if jsonb_typeof(new.value) <> 'object' or private.configuration_has_secret(new.value) then
    raise exception 'Configuration violates system_settings_value_no_secrets_check: object without secret fields required' using errcode = '23514';
  end if;
  if new.key = 'integrations.github_api_config' then
    v_fields := array['rate_limit_buffer', 'webhook_timeout_seconds'];
  elsif new.key = 'integrations.email_gateway_config' then
    v_fields := array['rate_limit_per_hour'];
    if new.value ? 'd09_gate_enforced' and new.value->'d09_gate_enforced' <> 'true'::jsonb then
      raise exception 'Notification policy gate cannot be disabled' using errcode = '23514';
    end if;
  elsif new.key = 'app.session_policy' then
    v_fields := array['timeout_minutes'];
  end if;
  if new.key = 'integrations.github_api_config' and (
    new.value - array['rate_limit_buffer','webhook_timeout_seconds','mock_mode'] <> '{}'::jsonb
    or (new.value ? 'mock_mode' and jsonb_typeof(new.value->'mock_mode') <> 'boolean')
  ) then raise exception 'Invalid GitHub configuration fields' using errcode = '23514'; end if;
  if new.key = 'integrations.email_gateway_config' and (
    new.value - array['rate_limit_per_hour','provider','d09_gate_enforced'] <> '{}'::jsonb
    or (new.value ? 'provider' and (jsonb_typeof(new.value->'provider') <> 'string' or char_length(new.value->>'provider') not between 1 and 100))
  ) then raise exception 'Invalid email configuration fields' using errcode = '23514'; end if;
  if new.key = 'app.session_policy' then
    if new.value - array['timeout_minutes','max_concurrent_sessions','require_mfa_for_staff'] <> '{}'::jsonb
      or (new.value ? 'require_mfa_for_staff' and jsonb_typeof(new.value->'require_mfa_for_staff') <> 'boolean') then
      raise exception 'Invalid session configuration fields' using errcode = '23514';
    end if;
    if new.value ? 'max_concurrent_sessions' then
      if jsonb_typeof(new.value->'max_concurrent_sessions') <> 'number' then
        raise exception 'Invalid session limit' using errcode = '23514';
      end if;
      if (new.value->>'max_concurrent_sessions')::numeric <= 0 or trunc((new.value->>'max_concurrent_sessions')::numeric) <> (new.value->>'max_concurrent_sessions')::numeric then
        raise exception 'Invalid session limit' using errcode = '23514';
      end if;
    end if;
  end if;
  foreach v_field in array coalesce(v_fields, '{}'::text[]) loop
    v_min := case v_field when 'rate_limit_buffer' then 50 when 'webhook_timeout_seconds' then 5 when 'rate_limit_per_hour' then 10 else 15 end;
    v_max := case v_field when 'rate_limit_buffer' then 2000 when 'webhook_timeout_seconds' then 60 when 'rate_limit_per_hour' then 10000 else 1440 end;
    if jsonb_typeof(new.value->v_field) is distinct from 'number' then
      raise exception 'Missing or invalid configuration field' using errcode = '23514';
    end if;
    if (new.value->>v_field)::numeric not between v_min and v_max
       or trunc((new.value->>v_field)::numeric) <> (new.value->>v_field)::numeric then
      raise exception 'Configuration field outside allowed integer limits' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.guard_system_configuration() from public, anon, authenticated, service_role;
create trigger system_settings_configuration_guard before insert or update on public.system_settings
for each row execute function private.guard_system_configuration();

create function public.update_system_setting(p_key text, p_value jsonb, p_description text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_actor uuid;
begin
  v_actor := private.require_role(array['platform_admin']::public.app_role[]);
  if p_key is null or p_value is null or char_length(p_description) > 500 then
    raise exception 'Invalid setting input' using errcode = '22023';
  end if;
  update public.system_settings set value = p_value, description = p_description, updated_by = v_actor
  where key = p_key;
  if not found then raise exception 'Setting unavailable' using errcode = '55000'; end if;
  -- Existing triggers record previous configuration, actor and append-only audit.
end;
$$;
revoke all on function public.update_system_setting(text,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.update_system_setting(text,jsonb,text) to authenticated;
