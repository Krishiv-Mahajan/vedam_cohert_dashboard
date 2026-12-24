-- Fix D7: Fallback audit reason for policy_decisions updates when
-- resolution_notes is omitted during policy version approval.

create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changed text[];
  v_id uuid;
  v_reason text;
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(key order by key), '{}') into v_changed
    from jsonb_each(v_new) n
    where n.value is distinct from v_old -> n.key
      and n.key not in ('updated_at');
    if cardinality(v_changed) = 0 then
      return new;
    end if;
  end if;

  begin
    v_id := (v_row ->> 'id')::uuid;
  exception when others then
    v_id := null;
  end;

  v_reason := coalesce(
    nullif(btrim(v_row ->> 'revoke_reason'), ''),
    nullif(btrim(v_row ->> 'decision_reason'), ''),
    nullif(btrim(v_row ->> 'resolution_notes'), ''),
    nullif(btrim(v_row ->> 'reason'), ''),
    nullif(btrim(v_row ->> 'summary'), ''),
    nullif(btrim(v_row ->> 'public_summary'), '')
  );

  if v_reason is null and tg_table_name = 'policy_decisions' and v_row ->> 'status' = 'resolved' then
    v_reason := 'Resolved policy decision ' || coalesce(nullif(btrim(v_row ->> 'code'), ''), 'unknown');
  end if;

  insert into public.audit_events (actor_id, action, entity_table, entity_id, entity_key, cohort_id, reason, metadata)
  values (
    (select auth.uid()),
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    v_id,
    case when v_id is null then coalesce(v_row ->> 'code', v_row ->> 'key') end,
    case when tg_table_name = 'cohorts' then v_id
         else nullif(v_row ->> 'cohort_id', '')::uuid end,
    v_reason,
    jsonb_build_object('changed_columns', coalesce(to_jsonb(v_changed), '[]'::jsonb))
  );

  return coalesce(new, old);
end;
$$;
