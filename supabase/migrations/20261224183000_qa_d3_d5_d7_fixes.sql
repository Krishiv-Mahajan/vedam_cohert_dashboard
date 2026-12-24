-- Fix remaining QA defects D3, D5, and D7:
-- 1. D3: Allow platform_admin (in addition to governance) to approve policy versions
--    while preserving separation of duties (drafter cannot approve).
-- 2. D5: Allow platform_admin (in addition to verification_lead) to reserve GitHub
--    import slots and stage GitHub repository import jobs/rows.
-- 3. D7: Populate descriptive audit reasons for policy catalogue registration,
--    inventory receiving/pricing/publishing, and project review recording.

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
  v_actor uuid := private.require_role(array['governance', 'platform_admin']::public.app_role[]);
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

-- D5: Allow platform_admin alongside verification_lead for GitHub repository import staging.
create or replace function public.reserve_github_import_slot(
  p_cohort_id uuid,
  p_limit integer default 200,
  p_window_minutes integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_requests integer;
begin
  if p_limit is null or p_limit < 1 or p_window_minutes is null or p_window_minutes < 1 then
    raise exception 'A limit and a window of at least one are required'
      using errcode = '22023';
  end if;

  perform private.require_role(
    array['verification_lead', 'platform_admin']::public.app_role[],
    p_cohort_id
  );

  v_window := to_timestamp(
    floor(extract(epoch from now()) / (p_window_minutes * 60)) * p_window_minutes * 60
  );

  insert into public.github_import_requests (cohort_id, window_start, requests)
  values (p_cohort_id, v_window, 1)
  on conflict (cohort_id, window_start) do update
    set requests = public.github_import_requests.requests + 1
    where public.github_import_requests.requests < p_limit
  returning requests into v_requests;

  return v_requests is not null;
end;
$$;

drop policy if exists "import jobs: verification leads read github imports" on public.import_jobs;
create policy "import jobs: verification leads read github imports"
on public.import_jobs for select to authenticated
using (
  import_type = 'github_repositories'
  and private.has_role(array['verification_lead', 'platform_admin']::public.app_role[], cohort_id)
);

drop policy if exists "import jobs: verification leads draft github imports" on public.import_jobs;
create policy "import jobs: verification leads draft github imports"
on public.import_jobs for insert to authenticated
with check (
  import_type = 'github_repositories'
  and requested_by = (select auth.uid())
  and status = 'draft'
  and private.has_role(array['verification_lead', 'platform_admin']::public.app_role[], cohort_id)
);

drop policy if exists "import jobs: verification leads update their github drafts" on public.import_jobs;
create policy "import jobs: verification leads update their github drafts"
on public.import_jobs for update to authenticated
using (
  import_type = 'github_repositories'
  and status in ('draft', 'validated')
  and requested_by = (select auth.uid())
  and private.has_role(array['verification_lead', 'platform_admin']::public.app_role[], cohort_id)
)
with check (
  import_type = 'github_repositories'
  and status in ('draft', 'validated', 'cancelled')
  and private.has_role(array['verification_lead', 'platform_admin']::public.app_role[], cohort_id)
);

drop policy if exists "import job rows: verification leads stage github rows" on public.import_job_rows;
create policy "import job rows: verification leads stage github rows"
on public.import_job_rows for insert to authenticated
with check (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.import_type = 'github_repositories'
      and j.status in ('draft', 'validated')
      and j.requested_by = (select auth.uid())
      and private.has_role(array['verification_lead', 'platform_admin']::public.app_role[], j.cohort_id)
  )
);

drop policy if exists "import jobs: only a verification lead stages github imports" on public.import_jobs;
create policy "import jobs: only a verification lead stages github imports"
on public.import_jobs as restrictive for insert to authenticated
with check (
  import_type <> 'github_repositories'
  or private.has_role(array['verification_lead', 'platform_admin']::public.app_role[], cohort_id)
);

drop policy if exists "import job rows: only a verification lead stages github rows" on public.import_job_rows;
create policy "import job rows: only a verification lead stages github rows"
on public.import_job_rows as restrictive for insert to authenticated
with check (
  not exists (
    select 1 from public.import_jobs j
    where j.id = job_id and j.import_type = 'github_repositories'
  )
  or exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.requested_by = (select auth.uid())
      and private.has_role(array['verification_lead', 'platform_admin']::public.app_role[], j.cohort_id)
  )
);

-- D7: Populate descriptive audit reasons for policy catalogue registration,
-- inventory receiving/pricing/publishing, and project review recording.
create or replace function public.register_programme_policy_catalogue()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance', 'platform_admin']::public.app_role[]);
  v_policy record;
  v_count integer := 0;
begin
  for v_policy in
    insert into public.policies(key, title, description, created_by)
    values
      ('contribution_awards', 'Contribution awards', 'XP, VC and first-merge bonus terms.', v_actor),
      ('consent', 'Consent and data retention', 'Portfolio consent, retention and confidential case access.', v_actor),
      ('graduate_terms', 'Graduate and exit terms', 'Benefit eligibility and redemption after membership ends.', v_actor),
      ('inventory_planning', 'Opening merchandise quantities', 'Planning stock and independent receiving quality checks.', v_actor),
      ('reservation_terms', 'Reservation expiry and collection', 'Collection windows, cancellation and fulfillment.', v_actor),
      ('github_access', 'Authentication and GitHub access', 'GitHub account connection and token handling.', v_actor),
      ('repository_eligibility', 'Repository eligibility revocation', 'Eligibility at the contribution merge date.', v_actor),
      ('quality_rubric', 'Contribution quality rubric', 'Review criteria and pass threshold.', v_actor),
      ('issue_claims', 'Issue claims policy', 'Duration of learner local work intent.', v_actor)
    on conflict (key) do nothing
    returning id, key
  loop
    perform private.record_audit(
      'policy.catalogue_registered',
      'policies',
      v_policy.id,
      null,
      'Registered programme policy catalogue entry: ' || v_policy.key,
      null,
      jsonb_build_object('key', v_policy.key)
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

create or replace function private.create_inventory_draft(
  p_request_id uuid, p_sku text, p_label text, p_item_id uuid default null,
  p_name text default null, p_description text default null, p_vc_price integer default null
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_item public.reward_items; v_variant public.reward_variants; v_audit public.audit_events; v_intent jsonb;
begin
  if p_request_id is null or p_sku is null or char_length(btrim(p_sku)) not between 1 and 64
    or p_label is null or char_length(btrim(p_label)) not between 1 and 100
    or (p_vc_price is not null and p_vc_price <= 0)
    or (p_description is not null and char_length(p_description) > 4000)
    or (p_item_id is null and (p_name is null or char_length(btrim(p_name)) not between 1 and 200))
    or (p_item_id is not null and (p_name is not null or p_description is not null)) then
    raise exception 'Invalid merchandise draft' using errcode = '22023';
  end if;
  v_intent := jsonb_build_object('sku', btrim(p_sku), 'label', btrim(p_label), 'item', p_item_id,
    'name', btrim(p_name), 'description', nullif(btrim(p_description), ''), 'vc_price', p_vc_price);
  perform pg_advisory_xact_lock(hashtextextended('inventory-draft:' || p_request_id::text, 0));
  select * into v_variant from public.reward_variants where id = p_request_id;
  if v_variant.id is not null then
    select * into v_audit from public.audit_events where action = 'inventory.variant.drafted' and entity_id = p_request_id limit 1;
    if v_audit.id is null or v_audit.actor_id is distinct from v_actor or v_audit.metadata->'intent' is distinct from v_intent then
      raise exception 'Draft request already used' using errcode = 'P5002';
    end if;
    return jsonb_build_object('variant_id', v_variant.id, 'item_id', v_variant.item_id);
  end if;
  if p_item_id is null then
    insert into public.reward_items(name, description, kind, status, created_by)
    values(btrim(p_name), nullif(btrim(p_description), ''), 'merchandise', 'draft', v_actor) returning * into v_item;
  else
    select * into v_item from public.reward_items where id = p_item_id for share;
    if v_item.id is null or v_item.kind <> 'merchandise' or v_item.status = 'retired' then
      raise exception 'Merchandise item unavailable' using errcode = 'P5001';
    end if;
  end if;
  insert into public.reward_variants(id, item_id, sku, label, vc_price, status)
  values(p_request_id, v_item.id, btrim(p_sku), btrim(p_label), p_vc_price, 'draft');
  perform private.record_audit(
    'inventory.variant.drafted',
    'reward_variants',
    p_request_id,
    null,
    'Drafted merchandise variant ' || btrim(p_sku),
    null,
    jsonb_build_object('intent', v_intent, 'item_id', v_item.id),
    p_request_id::text
  );
  return jsonb_build_object('variant_id', p_request_id, 'item_id', v_item.id);
end;
$$;

create or replace function private.record_inventory_plan(
  p_request_id uuid, p_variant_id uuid, p_quantity integer,
  p_unit_cost numeric default null, p_notes text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_plan public.inventory_plans;
begin
  if p_request_id is null or p_variant_id is null or p_quantity is null or p_quantity < 0
    or (p_unit_cost is not null and (p_unit_cost not between 0 and 9999999999.99 or p_unit_cost * 100 <> trunc(p_unit_cost * 100)))
    or char_length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Invalid inventory proposal' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('inventory-plan:' || p_request_id::text, 0));
  select * into v_plan from public.inventory_plans where id = p_request_id;
  if v_plan.id is not null then
    if v_plan.created_by is distinct from v_actor or v_plan.variant_id <> p_variant_id
      or v_plan.proposed_quantity <> p_quantity or v_plan.proposed_unit_cost is distinct from p_unit_cost
      or v_plan.notes is distinct from nullif(btrim(p_notes), '') or v_plan.source_import_job_id is not null then
      raise exception 'Proposal request already used' using errcode = 'P5002';
    end if;
    return v_plan.id;
  end if;
  if not exists(select 1 from public.reward_variants v join public.reward_items i on i.id = v.item_id
    where v.id = p_variant_id and i.kind = 'merchandise' and i.status <> 'retired' and v.status <> 'retired') then
    raise exception 'Merchandise variant unavailable' using errcode = 'P5001';
  end if;
  insert into public.inventory_plans(id, variant_id, proposed_quantity, proposed_unit_cost, notes, created_by)
  values(p_request_id, p_variant_id, p_quantity, p_unit_cost, nullif(btrim(p_notes), ''), v_actor);
  perform private.record_audit(
    'inventory.plan.recorded',
    'inventory_plans',
    p_request_id,
    null,
    coalesce(nullif(btrim(p_notes), ''), 'Recorded inventory plan proposal'),
    null,
    jsonb_build_object('variant_id', p_variant_id, 'proposed_quantity', p_quantity),
    p_request_id::text
  );
  return p_request_id;
end;
$$;

create or replace function private.record_inventory_delivery(
  p_request_id uuid, p_variant_id uuid, p_delivered integer,
  p_accepted integer, p_damaged integer, p_inspection_notes text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian']::public.app_role[]);
  v_receipt public.inventory_receipts;
begin
  if p_request_id is null or p_variant_id is null or p_delivered is null or p_accepted is null or p_damaged is null
    or least(p_delivered, p_accepted, p_damaged) < 0 or p_accepted::bigint + p_damaged > p_delivered
    or p_inspection_notes is null or char_length(btrim(p_inspection_notes)) not between 1 and 2000 then
    raise exception 'Invalid delivery inspection' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('inventory-delivery:' || p_request_id::text, 0));
  select * into v_receipt from public.inventory_receipts where id = p_request_id;
  if v_receipt.id is not null then
    if v_receipt.received_by is distinct from v_actor or v_receipt.variant_id <> p_variant_id
      or (v_receipt.quantity_delivered, v_receipt.quantity_accepted, v_receipt.quantity_damaged)
        is distinct from (p_delivered, p_accepted, p_damaged)
      or v_receipt.inspection_notes is distinct from btrim(p_inspection_notes) then
      raise exception 'Delivery request already used' using errcode = 'P5002';
    end if;
    return v_receipt.id;
  end if;
  if not exists(select 1 from public.reward_variants v join public.reward_items i on i.id = v.item_id
    where v.id = p_variant_id and i.kind = 'merchandise' and i.status <> 'retired' and v.status <> 'retired') then
    raise exception 'Merchandise variant unavailable' using errcode = 'P5001';
  end if;
  insert into public.inventory_receipts(id, variant_id, quantity_delivered, quantity_accepted, quantity_damaged, inspection_notes, received_by)
  values(p_request_id, p_variant_id, p_delivered, p_accepted, p_damaged, btrim(p_inspection_notes), v_actor);
  perform private.record_audit(
    'inventory.delivery.recorded',
    'inventory_receipts',
    p_request_id,
    null,
    btrim(p_inspection_notes),
    null,
    jsonb_build_object('variant_id', p_variant_id),
    p_request_id::text
  );
  return p_request_id;
end;
$$;

create or replace function private.price_inventory_variant(p_variant_id uuid, p_vc_price integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_variant public.reward_variants;
begin
  if p_vc_price is null or p_vc_price <= 0 then
    raise exception 'Positive VC price required' using errcode = '22023';
  end if;
  select * into v_variant from public.reward_variants where id = p_variant_id for update;
  if v_variant.id is null or v_variant.status not in ('draft', 'confirmed')
    or not exists(select 1 from public.reward_items where id = v_variant.item_id and kind = 'merchandise' and status <> 'retired') then
    raise exception 'Only draft merchandise can be priced' using errcode = 'P5001';
  end if;
  if v_variant.vc_price = p_vc_price then return; end if;
  update public.reward_variants set vc_price = p_vc_price where id = p_variant_id;
  perform private.record_audit(
    'inventory.variant.priced',
    'reward_variants',
    p_variant_id,
    null,
    'Updated merchandise VC price to ' || p_vc_price::text,
    null,
    jsonb_build_object('vc_price', p_vc_price)
  );
end;
$$;

create or replace function private.publish_received_merchandise(p_variant_id uuid, p_terms_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_variant public.reward_variants; v_item public.reward_items; v_terms public.reward_offer_terms;
begin
  select * into v_variant from public.reward_variants where id = p_variant_id for update;
  select * into v_item from public.reward_items where id = v_variant.item_id for update;
  if v_variant.id is null or v_item.kind <> 'merchandise' or v_item.status = 'retired' or v_variant.status = 'retired' then
    raise exception 'Merchandise unavailable' using errcode = 'P5001';
  end if;
  if v_item.status = 'published' and v_item.offer_terms_id is distinct from p_terms_id then
    raise exception 'Published item uses different terms' using errcode = 'P5001';
  end if;
  if v_item.status = 'published' and v_variant.status = 'published' then return; end if;
  select * into v_terms from public.reward_offer_terms where id = p_terms_id and status = 'approved' for share;
  if v_terms.id is null then raise exception 'Approved terms required' using errcode = 'P5003'; end if;
  perform private.assert_decision_resolved('D05');
  if v_variant.vc_price is null or v_variant.vc_price <= 0 or v_variant.available_qty < 1
    or not exists(select 1 from public.inventory_receipts where variant_id = p_variant_id and status = 'confirmed' and quantity_accepted > 0) then
    raise exception 'Checked accepted stock and price required' using errcode = 'P5003';
  end if;
  update public.reward_items set status = 'published', offer_terms_id = p_terms_id where id = v_item.id;
  update public.reward_variants set status = 'published' where id = p_variant_id;
  perform private.record_audit(
    'inventory.merchandise.published',
    'reward_variants',
    p_variant_id,
    null,
    'Published received merchandise variant',
    null,
    jsonb_build_object('item_id', v_item.id, 'terms_id', p_terms_id)
  );
end;
$$;

create or replace function public.review_project(
  p_project_id uuid, p_expected_round integer, p_decision public.project_review_decision, p_notes text,
  p_repository_confirmed boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_project public.projects;
  v_review_id uuid;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if not found or not private.project_panel_member(v_project, v_actor, array['technical_lead']::public.app_role[]) then
    raise exception 'Project is unavailable' using errcode = '42501';
  end if;
  if v_project.status <> 'verification_requested' or p_expected_round is distinct from v_project.verification_round then
    raise exception 'Project has changed' using errcode = 'P2301';
  end if;
  if p_decision is null or p_notes is null or p_notes !~ '[^[:space:]]' or char_length(btrim(p_notes)) > 10000 then
    raise exception 'Review notes and decision are required' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.project_reviews r
    where r.project_id = p_project_id and r.verification_round = p_expected_round and r.reviewer_id = v_actor
  ) then
    raise exception 'A review is already recorded for this round' using errcode = 'P2306';
  end if;

  if p_decision = 'verify' then
    if p_repository_confirmed is distinct from true then
      raise exception 'Confirm the project repository association before recommending verification' using errcode = 'P2308';
    end if;
    perform 1 from public.repositories
      where id = v_project.repository_id and not is_archived and not is_deleted for update;
    if not found or not private.project_evidence_complete(v_project) then
      raise exception 'Project evidence or repository is incomplete' using errcode = 'P2304';
    end if;
    if exists (
      select 1 from public.repository_classifications c
      where c.repository_id = v_project.repository_id and c.category = 'verified' and upper_inf(c.effective_period)
    ) or exists (
      select 1 from public.projects p
      where p.repository_id = v_project.repository_id and p.verified_at is not null
    ) then
      raise exception 'Repository already has a verification or pending classification' using errcode = 'P2307';
    end if;
  end if;

  insert into public.project_reviews (project_id, reviewer_id, decision, notes, verification_round, repository_confirmed)
  values (p_project_id, v_actor, p_decision, btrim(p_notes), p_expected_round, p_decision = 'verify')
  returning id into v_review_id;

  if p_decision in ('request_changes', 'decline') then
    update public.projects set status = 'incubating', listed_at = null where id = p_project_id;
  end if;
  perform private.record_audit(
    'project.review.recorded',
    'projects',
    p_project_id,
    v_project.cohort_id,
    btrim(p_notes),
    null,
    jsonb_build_object('review_id', v_review_id, 'decision', p_decision, 'round', p_expected_round, 'repository_confirmed', p_decision = 'verify')
  );
  return v_review_id;
end;
$$;
