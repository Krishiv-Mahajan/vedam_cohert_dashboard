-- Migration: 20261118190000_policy_versions_hardening.sql
-- Description: Harden approve_policy_version:
-- 1. Validate decision codes (format, existence, unicity, reject already-resolved).
-- 2. Enforce policy-to-decision association (fail-closed if unratified).
-- 3. Block decision resolution when required config paths are unresolved or missing.
-- 4. Accept and record atomic resolution notes on policy_decisions (up to 2000 chars, trimmed).
-- 5. Record approval rationale in policy_version_comments.
-- 6. Preserve backward compatibility for 2-arg, 3-arg, and 4-arg callers.

drop function if exists public.approve_policy_version(uuid, timestamptz, text[]);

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
          if exists (
            select 1 from unnest(v_version.unresolved_keys) k
            where 'tiers.B1.xp' = k or 'tiers.B1.xp' like k || '.%'
          ) then
            raise exception 'Cannot resolve decision D01: policy version % marks tiers.B1.xp as unresolved', p_version_id
              using errcode = '22023';
          end if;
          if (v_version.config #> array['tiers', 'B1', 'xp']) is null then
            raise exception 'Cannot resolve decision D01: policy version % config is missing required path tiers.B1.xp', p_version_id
              using errcode = '22023';
          end if;

        when 'D06' then
          if v_policy.key <> 'contribution_awards' then
            raise exception 'Policy % cannot resolve decision D06: only contribution_awards is authorized', v_policy.key
              using errcode = '42501';
          end if;
          if exists (
            select 1 from unnest(v_version.unresolved_keys) k
            where 'first_merge_bonus.coauthors_eligible' = k or 'first_merge_bonus.coauthors_eligible' like k || '.%'
          ) then
            raise exception 'Cannot resolve decision D06: policy version % marks first_merge_bonus.coauthors_eligible as unresolved', p_version_id
              using errcode = '22023';
          end if;
          if (v_version.config #> array['first_merge_bonus', 'coauthors_eligible']) is null then
            raise exception 'Cannot resolve decision D06: policy version % config is missing required path first_merge_bonus.coauthors_eligible', p_version_id
              using errcode = '22023';
          end if;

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

grant execute on function public.approve_policy_version(uuid, timestamptz, text[], text) to authenticated;
