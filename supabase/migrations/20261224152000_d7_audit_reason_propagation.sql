-- Fix D7 (#214): Propagate non-null, non-confidential audit reasons for
-- policy_versions trigger events, approve_policy_version, and approve_import_job.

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

create or replace function public.approve_import_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_actor uuid;
  v_conflict_count integer;
  v_row_count integer;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  if v_job.status <> 'validated' then
    raise exception 'Import job % must be validated before approval (current status: %)', p_job_id, v_job.status;
  end if;

  if v_job.import_type = 'admissions_roster' then
    v_actor := private.require_role(array['governance']::public.app_role[]);
  else
    v_actor := private.require_role(
      array['governance', 'curriculum_lead', 'rewards_custodian', 'finance_lead']::public.app_role[],
      v_job.cohort_id
    );
  end if;

  if v_actor = v_job.requested_by then
    raise exception 'Separation of duties: the requester cannot approve their own import' using errcode = '42501';
  end if;

  select count(*) into v_row_count from public.import_job_rows where job_id = p_job_id;
  if v_row_count = 0 then
    raise exception 'Cannot approve an import job with no staged rows';
  end if;

  select count(*) into v_conflict_count
  from public.import_job_rows
  where job_id = p_job_id and action = 'conflict';

  if v_conflict_count > 0 then
    raise exception 'Cannot approve import job with % unresolved conflict(s)', v_conflict_count
      using errcode = '42501';
  end if;

  update public.import_jobs
  set status = 'approved',
      approved_by = v_actor,
      approved_at = now(),
      updated_at = now()
  where id = p_job_id;

  perform private.record_audit(
    'import.approved',
    'import_jobs',
    p_job_id,
    v_job.cohort_id,
    'Approved ' || v_job.import_type::text || ' import (' || coalesce(nullif(btrim(v_job.source_reference), ''), p_job_id::text) || ')'
  );
end;
$$;

create or replace function public.approve_policy_version(
  p_version_id uuid,
  p_effective_from timestamptz,
  p_resolves_decisions text[] default '{}',
  p_resolution_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance']::public.app_role[]);
  v_version public.policy_versions;
  v_policy public.policies;
  v_code text;
  v_decision public.policy_decisions;
  v_trimmed_notes text;
  v_has_duplicates boolean;
begin
  select * into v_version from public.policy_versions where id = p_version_id for update;

  if v_version.id is null or v_version.status not in ('draft', 'in_review') then
    raise exception 'Policy version % is not awaiting approval', p_version_id;
  end if;

  if v_version.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve this policy version'
      using errcode = '42501';
  end if;

  if p_effective_from < now() - interval '5 minutes' then
    raise exception 'Policies cannot take effect retroactively';
  end if;

  select * into v_policy from public.policies where id = v_version.policy_id;
  if v_policy.id is null then
    raise exception 'Parent policy % does not exist', v_version.policy_id;
  end if;

  if p_resolution_notes is not null then
    v_trimmed_notes := trim(p_resolution_notes);
    if char_length(v_trimmed_notes) = 0 then
      v_trimmed_notes := null;
    elsif char_length(v_trimmed_notes) > 2000 then
      raise exception 'Resolution notes cannot exceed 2000 characters'
        using errcode = '22023';
    end if;
  end if;

  if p_resolves_decisions is not null and cardinality(p_resolves_decisions) > 0 then
    select count(distinct d) <> cardinality(p_resolves_decisions)
      into v_has_duplicates
      from unnest(p_resolves_decisions) d;

    if v_has_duplicates then
      raise exception 'Duplicate decision codes in resolution list'
        using errcode = '22023';
    end if;

    foreach v_code in array p_resolves_decisions loop
      if v_code !~ '^D[0-9]{2}$' then
        raise exception 'Malformed policy decision code %', v_code
          using errcode = '22023';
      end if;

      select * into v_decision from public.policy_decisions where code = v_code for update;
      if v_decision.code is null then
        raise exception 'Unknown policy decision code %', v_code
          using errcode = '22023';
      end if;

      if v_decision.status = 'resolved' then
        raise exception 'Policy decision % is already resolved by version %', v_code, v_decision.resolved_by_version_id
          using errcode = '22023';
      end if;

      case v_code
        when 'D01' then
          if v_policy.key <> 'contribution_awards' then
            raise exception 'Policy % cannot resolve decision D01: only contribution_awards is authorized', v_policy.key
              using errcode = '42501';
          end if;
          perform private.assert_decision_config(
            v_version.config, v_version.unresolved_keys, p_version_id, v_code,
            '[{"path":"tiers.B1.xp","type":"number","min_value":0},{"path":"tiers.B1.vc","type":"number","min_value":0}]'::jsonb
          );

        when 'D06' then
          if v_policy.key <> 'contribution_awards' then
            raise exception 'Policy % cannot resolve decision D06: only contribution_awards is authorized', v_policy.key
              using errcode = '42501';
          end if;
          perform private.assert_decision_config(
            v_version.config, v_version.unresolved_keys, p_version_id, v_code,
            '[{"path":"first_merge_bonus.coauthors_eligible","type":"boolean"}]'::jsonb
          );

        when 'D07' then
          if v_policy.key <> 'consent' then
            raise exception 'Policy % cannot resolve decision D07: only consent is authorized', v_policy.key
              using errcode = '42501';
          end if;
          if exists (
            select 1 from unnest(v_version.unresolved_keys) k
            where 'retention' = k or 'consent' = k or k like 'consent.%' or k like 'retention.%'
          ) then
            raise exception 'Cannot resolve decision D07: policy version % marks consent/retention as unresolved', p_version_id
              using errcode = '22023';
          end if;

        when 'D12' then
          if v_policy.key <> 'graduate_terms' then
            raise exception 'Policy % cannot resolve decision D12: only graduate_terms is authorized', v_policy.key
              using errcode = '42501';
          end if;
          if exists (
            select 1 from unnest(v_version.unresolved_keys) k
            where 'redemption_window' = k or 'graduate_terms' = k or k like 'graduate_terms.%'
          ) then
            raise exception 'Cannot resolve decision D12: policy version % marks graduate_terms as unresolved', p_version_id
              using errcode = '22023';
          end if;

        when 'D02' then
          if v_policy.key <> 'inventory_planning' then
            raise exception 'Policy % cannot resolve decision D02: only inventory_planning is authorized', v_policy.key
              using errcode = '42501';
          end if;
          perform private.assert_decision_config(
            v_version.config, v_version.unresolved_keys, p_version_id, v_code,
            '[{"path":"planning_stock.redeemable_after_qc","type":"boolean"}]'::jsonb
          );

        when 'D05' then
          if v_policy.key <> 'reservation_terms' then
            raise exception 'Policy % cannot resolve decision D05: only reservation_terms is authorized', v_policy.key
              using errcode = '42501';
          end if;
          perform private.assert_decision_config(
            v_version.config, v_version.unresolved_keys, p_version_id, v_code,
            '[{"path":"collection_window_days","type":"number","min_value":1,"whole":true}]'::jsonb
          );

        when 'D08' then
          if v_policy.key <> 'github_access' then
            raise exception 'Policy % cannot resolve decision D08: only github_access is authorized', v_policy.key
              using errcode = '42501';
          end if;
          perform private.assert_decision_config(
            v_version.config, v_version.unresolved_keys, p_version_id, v_code,
            '[{"path":"connect_mode","type":"string","allowed":["oauth_once"]},{"path":"token_handling","type":"string","allowed":["discard_after_ownership"]}]'::jsonb
          );

        when 'D11' then
          if v_policy.key <> 'repository_eligibility' then
            raise exception 'Policy % cannot resolve decision D11: only repository_eligibility is authorized', v_policy.key
              using errcode = '42501';
          end if;
          perform private.assert_decision_config(
            v_version.config, v_version.unresolved_keys, p_version_id, v_code,
            '[{"path":"eligibility_judged_at","type":"string","allowed":["merge_date"]}]'::jsonb
          );

        else
          raise exception 'Policy % cannot resolve decision %: no authoritative association is established in repository contracts', v_policy.key, v_code
            using errcode = '42501';
      end case;

    end loop;
  else
    if v_trimmed_notes is not null then
      raise exception 'Resolution notes provided but no decisions were specified to resolve'
        using errcode = '22023';
    end if;
  end if;

  update public.policy_versions
  set status = 'superseded', effective_to = p_effective_from
  where policy_id = v_version.policy_id
    and status = 'approved'
    and effective_to is null;

  update public.policy_versions
  set status = 'approved',
      approved_by = v_actor,
      approved_at = now(),
      effective_from = p_effective_from
  where id = p_version_id;

  if p_resolves_decisions is not null and cardinality(p_resolves_decisions) > 0 then
    update public.policy_decisions
    set status = 'resolved',
        resolved_by_version_id = p_version_id,
        resolved_by = v_actor,
        resolved_at = now(),
        resolution_notes = v_trimmed_notes
    where code = any (p_resolves_decisions);
  end if;

  if v_trimmed_notes is not null then
    insert into public.policy_version_comments (policy_version_id, author_id, body)
    values (p_version_id, v_actor, 'Approval: ' || v_trimmed_notes);
  end if;

  perform private.record_audit(
    'policy.version.approved',
    'policy_versions',
    p_version_id,
    null,
    coalesce(v_trimmed_notes, 'Approved ' || v_policy.key || ' v' || v_version.version_number::text),
    p_version_id,
    jsonb_build_object(
      'resolves_decisions', to_jsonb(p_resolves_decisions),
      'has_resolution_notes', v_trimmed_notes is not null
    )
  );
end;
$$;
