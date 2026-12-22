-- Associates four more policy decisions with the policy that may resolve them.
--
-- The hardened approve_policy_version only authorises a decision to be resolved
-- through the policy named in its case arm, and only D01, D06, D07 and D12 had
-- one. This migration adds the four decisions the council has now fully settled
-- and that have a real consumer or a real value to record:
--
--   D02  opening merchandise quantities -> inventory_planning
--   D05  reservation expiry and collection -> reservation_terms
--   D08  authentication and GitHub access -> github_access
--   D11  repository eligibility revocation -> repository_eligibility
--
-- D03 (start date), D04 (roster and scopes), D09 (external reminders) and D10
-- (service targets) are deliberately left without an association: their
-- remaining parts are still open, so they must stay unapprovable.
--
-- The function body below is the existing one from
-- 20261118190000_policy_versions_hardening.sql, unchanged apart from the four
-- new arms: the governance requirement, the drafter/approver separation, the
-- no-backdating rule, the supersede behaviour, the notes validation and the
-- audit event are all as they were.
--
-- Each new arm requires a config path that carries the actual decision, so a
-- version cannot be approved hollow. The older arms for D01 and D06 are moved
-- onto the same check, which also rejects a JSON null and a value of the wrong
-- type; D07 and D12 keep their unresolved-key check, which is all they had.

-- Required-value check for a decision's association.
--
-- `#>` distinguishes an absent path from a JSON null, so a presence test alone
-- lets `{"collection_window_days": null}` through and the decision is closed on
-- a value nobody supplied. A path also counts as unresolved when the version
-- lists it, a parent of it, or anything under it in unresolved_keys.
create or replace function private.assert_decision_config(
  p_config jsonb,
  p_unresolved_keys text[],
  p_version_id uuid,
  p_code text,
  p_requirements jsonb
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_req record;
  v_value jsonb;
begin
  for v_req in
    select * from jsonb_to_recordset(p_requirements)
      as r(path text, type text, min_value numeric, whole boolean, allowed jsonb)
  loop
    if exists (
      select 1 from unnest(coalesce(p_unresolved_keys, array[]::text[])) k
      where k = v_req.path
         or k like v_req.path || '.%'
         or v_req.path like k || '.%'
    ) then
      raise exception 'Cannot resolve decision %: policy version % marks % as unresolved', p_code, p_version_id, v_req.path
        using errcode = '22023';
    end if;

    v_value := p_config #> string_to_array(v_req.path, '.');

    if v_value is null or jsonb_typeof(v_value) = 'null' then
      raise exception 'Cannot resolve decision %: policy version % config is missing required path %', p_code, p_version_id, v_req.path
        using errcode = '22023';
    end if;

    if jsonb_typeof(v_value) <> v_req.type then
      raise exception 'Cannot resolve decision %: policy version % config path % must be a % (found %)', p_code, p_version_id, v_req.path, v_req.type, jsonb_typeof(v_value)
        using errcode = '22023';
    end if;

    if v_req.type = 'string' and btrim(coalesce(v_value #>> '{}', '')) = '' then
      raise exception 'Cannot resolve decision %: policy version % config path % cannot be empty', p_code, p_version_id, v_req.path
        using errcode = '22023';
    end if;

    if v_req.type = 'number' then
      if (v_value #>> '{}')::numeric < 0 then
        raise exception 'Cannot resolve decision %: policy version % config path % cannot be negative', p_code, p_version_id, v_req.path
          using errcode = '22023';
      end if;

      if coalesce(v_req.whole, false) and (v_value #>> '{}')::numeric <> trunc((v_value #>> '{}')::numeric) then
        raise exception 'Cannot resolve decision %: policy version % config path % must be a whole number', p_code, p_version_id, v_req.path
          using errcode = '22023';
      end if;

      if v_req.min_value is not null and (v_value #>> '{}')::numeric < v_req.min_value then
        raise exception 'Cannot resolve decision %: policy version % config path % must be at least %', p_code, p_version_id, v_req.path, v_req.min_value
          using errcode = '22023';
      end if;
    end if;

    if v_req.allowed is not null and not (v_req.allowed @> jsonb_build_array(v_value)) then
      raise exception 'Cannot resolve decision %: policy version % config path % must be one of %', p_code, p_version_id, v_req.path, v_req.allowed
        using errcode = '22023';
    end if;
  end loop;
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
  -- 1. Lock and validate policy version
  select * into v_version from public.policy_versions where id = p_version_id for update;

  if v_version.id is null or v_version.status not in ('draft', 'in_review') then
    raise exception 'Policy version % is not awaiting approval', p_version_id;
  end if;

  -- 2. Separation of duties: Drafter cannot approve
  if v_version.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve this policy version'
      using errcode = '42501';
  end if;

  -- 3. Non-retroactivity constraint
  if p_effective_from < now() - interval '5 minutes' then
    raise exception 'Policies cannot take effect retroactively';
  end if;

  -- 4. Retrieve parent policy metadata
  select * into v_policy from public.policies where id = v_version.policy_id;
  if v_policy.id is null then
    raise exception 'Parent policy % does not exist', v_version.policy_id;
  end if;

  -- 5. Validate resolution notes
  if p_resolution_notes is not null then
    v_trimmed_notes := trim(p_resolution_notes);
    if char_length(v_trimmed_notes) = 0 then
      v_trimmed_notes := null;
    elsif char_length(v_trimmed_notes) > 2000 then
      raise exception 'Resolution notes cannot exceed 2000 characters'
        using errcode = '22023';
    end if;
  end if;

  -- 6. Validate decision codes (if any)
  if p_resolves_decisions is not null and cardinality(p_resolves_decisions) > 0 then
    -- Check for duplicate codes
    select count(distinct d) <> cardinality(p_resolves_decisions)
      into v_has_duplicates
      from unnest(p_resolves_decisions) d;

    if v_has_duplicates then
      raise exception 'Duplicate decision codes in resolution list'
        using errcode = '22023';
    end if;

    foreach v_code in array p_resolves_decisions loop
      -- Validate format
      if v_code !~ '^D[0-9]{2}$' then
        raise exception 'Malformed policy decision code %', v_code
          using errcode = '22023';
      end if;

      -- Check existence and lock
      select * into v_decision from public.policy_decisions where code = v_code for update;
      if v_decision.code is null then
        raise exception 'Unknown policy decision code %', v_code
          using errcode = '22023';
      end if;

      -- Check status
      if v_decision.status = 'resolved' then
        raise exception 'Policy decision % is already resolved by version %', v_code, v_decision.resolved_by_version_id
          using errcode = '22023';
      end if;

      -- 7. Policy-to-Decision Association & Unresolved Key Enforcement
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

  -- 8. Supersede existing active version (if any)
  update public.policy_versions
  set status = 'superseded', effective_to = p_effective_from
  where policy_id = v_version.policy_id
    and status = 'approved'
    and effective_to is null;

  -- 9. Approve target version
  update public.policy_versions
  set status = 'approved',
      approved_by = v_actor,
      approved_at = now(),
      effective_from = p_effective_from
  where id = p_version_id;

  -- 10. Update decisions (if specified)
  if p_resolves_decisions is not null and cardinality(p_resolves_decisions) > 0 then
    update public.policy_decisions
    set status = 'resolved',
        resolved_by_version_id = p_version_id,
        resolved_by = v_actor,
        resolved_at = now(),
        resolution_notes = v_trimmed_notes
    where code = any (p_resolves_decisions);
  end if;

  -- 11. Record approval comment (if notes provided)
  if v_trimmed_notes is not null then
    insert into public.policy_version_comments (policy_version_id, author_id, body)
    values (p_version_id, v_actor, 'Approval: ' || v_trimmed_notes);
  end if;

  -- 12. Record audit event
  perform private.record_audit(
    'policy.version.approved', 'policy_versions', p_version_id, null, null, p_version_id,
    jsonb_build_object(
      'resolves_decisions', to_jsonb(p_resolves_decisions),
      'has_resolution_notes', v_trimmed_notes is not null
    )
  );
end;
$$;
