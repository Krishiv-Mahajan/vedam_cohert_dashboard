-- Migration: 20261226130000_qa_fixes_and_pilot_seed.sql
-- 1) list_eligible_import_approvers: lets import requesters/staff see who can approve a validated import job
--    without weakening two-person separation of duties.
-- 2) list_eligible_claim_reviewers: lets verification leads pick an eligible, unconflicted scorer
--    for a contribution claim instead of guessing raw UUIDs.
-- 3) QA/Pilot seed data (safe to remove before general production):
--    Seeds approved programme-wide reward_offer_terms + sample published merchandise & benefit items
--    so Rewards Catalogue, Inventory Receiving, and Future Benefits can be exercised end-to-end.

create or replace function public.list_eligible_import_approvers(p_job_id uuid)
returns table (
  user_id uuid,
  display_name text,
  role public.app_role
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_allowed_roles public.app_role[];
begin
  select * into v_job
  from public.import_jobs
  where id = p_job_id;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  perform private.require_role(
    array[
      'platform_admin',
      'governance',
      'curriculum_lead',
      'rewards_custodian',
      'finance_lead',
      'event_operations'
    ]::public.app_role[],
    v_job.cohort_id
  );

  if v_job.import_type = 'admissions_roster' then
    v_allowed_roles := array['governance']::public.app_role[];
  elsif v_job.import_type = 'budget' then
    v_allowed_roles := array['governance', 'finance_lead']::public.app_role[];
  else
    v_allowed_roles := array[
      'governance',
      'curriculum_lead',
      'rewards_custodian',
      'finance_lead'
    ]::public.app_role[];
  end if;

  return query
  select distinct on (g.user_id, g.role)
    g.user_id,
    coalesce(nullif(trim(p.display_name), ''), 'Staff Member') as display_name,
    g.role
  from public.role_grants g
  join public.profiles p on p.id = g.user_id
  where g.role = any (v_allowed_roles)
    and g.status = 'active'
    and g.valid_from <= now()
    and (g.valid_until is null or g.valid_until > now())
    and g.user_id <> v_job.requested_by
    and (
      g.scope_type = 'global'
      or (v_job.cohort_id is not null and g.scope_type = 'cohort' and g.scope_id = v_job.cohort_id)
    )
  order by g.user_id, g.role;
end;
$$;

revoke all on function public.list_eligible_import_approvers(uuid) from public, anon, authenticated;
grant execute on function public.list_eligible_import_approvers(uuid) to authenticated;

create or replace function public.list_eligible_claim_reviewers(
  p_claim_id uuid,
  p_kind public.review_kind default 'primary'
)
returns table (
  user_id uuid,
  display_name text,
  is_senior boolean,
  scope_type public.grant_scope_type
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claim public.contribution_claims;
  v_actor uuid;
  v_kind public.review_kind := coalesce(p_kind, 'primary');
begin
  select * into v_claim
  from public.contribution_claims
  where id = p_claim_id;

  if v_claim.id is null then
    raise exception 'Claim % not found', p_claim_id;
  end if;

  v_actor := private.require_role(
    array['verification_lead', 'governance']::public.app_role[],
    v_claim.cohort_id
  );

  return query
  select distinct on (g.user_id)
    g.user_id,
    coalesce(nullif(trim(p.display_name), ''), 'Scorer') as display_name,
    g.is_senior,
    g.scope_type
  from public.role_grants g
  join public.profiles p on p.id = g.user_id
  where g.role = 'scorer'
    and g.status = 'active'
    and g.valid_from <= now()
    and (g.valid_until is null or g.valid_until > now())
    and g.user_id <> v_actor
    and private.reviewer_is_eligible(p_claim_id, g.user_id, v_kind)
  order by g.user_id, g.is_senior desc;
end;
$$;

revoke all on function public.list_eligible_claim_reviewers(uuid, public.review_kind) from public, anon, authenticated;
grant execute on function public.list_eligible_claim_reviewers(uuid, public.review_kind) to authenticated;

-- ============================================================================
-- QA/Pilot seed data (safe to remove before general production)
-- ============================================================================
do $$
declare
  v_staff_1 uuid;
  v_staff_2 uuid;
  v_terms_id uuid;
  v_next_version integer;
  v_merch_item_id uuid;
  v_merch_variant_id uuid;
  v_benefit_item_id uuid;
  v_benefit_variant_id uuid;
  v_benefit_terms_id uuid;
  v_cohort_id uuid;
  v_cal_version integer;
  v_content_public_id uuid;
  v_content_cohort_id uuid;
begin
  -- Prefer two distinct active staff profiles; fallback to any two profiles
  select g.user_id into v_staff_1
  from public.role_grants g
  where g.status = 'active'
    and g.role in ('governance', 'platform_admin', 'finance_lead', 'rewards_custodian')
  order by g.created_at asc
  limit 1;

  if v_staff_1 is null then
    select id into v_staff_1 from public.profiles order by created_at asc limit 1;
  end if;

  select g.user_id into v_staff_2
  from public.role_grants g
  where g.status = 'active'
    and g.role in ('governance', 'platform_admin', 'finance_lead', 'rewards_custodian')
    and g.user_id <> v_staff_1
  order by g.created_at asc
  limit 1;

  if v_staff_2 is null then
    select id into v_staff_2
    from public.profiles
    where id <> v_staff_1
    order by created_at asc
    limit 1;
  end if;

  -- Cannot satisfy drafted_by <> approved_by without two distinct profiles
  if v_staff_1 is null or v_staff_2 is null then
    return;
  end if;

  -- 1. Ensure an approved programme-wide reward_offer_terms version exists (benefit_item_id IS NULL)
  select id into v_terms_id
  from public.reward_offer_terms
  where status = 'approved'
    and benefit_item_id is null
  order by version_number desc
  limit 1;

  if v_terms_id is null then
    select coalesce(max(version_number), 0) + 1 into v_next_version
    from public.reward_offer_terms;

    insert into public.reward_offer_terms (
      version_number,
      status,
      hold_duration,
      collection_window,
      cancellation_terms,
      exchange_rules,
      drafted_by,
      approved_by,
      approved_at
    )
    values (
      v_next_version,
      'approved',
      interval '7 days',
      '14 days from reservation confirmation at campus desk (QA Sample)',
      'Free cancellation before fulfillment; expired holds release VC automatically.',
      'Size exchanges permitted within 7 days for unworn merchandise.',
      v_staff_1,
      v_staff_2,
      now()
    )
    returning id into v_terms_id;
  end if;

  -- 2. Seed a published sample merchandise item + variant + stock movement
  if not exists (
    select 1 from public.reward_variants where sku = 'TEST-QA-HOODIE-M'
  ) then
    insert into public.reward_items (
      name,
      description,
      kind,
      status,
      offer_terms_id,
      created_by
    )
    values (
      'Vedam Cohort Hoodie (QA Sample)',
      'Sample published merchandise item for QA & pilot verification. Retire before general launch.',
      'merchandise',
      'published',
      v_terms_id,
      v_staff_1
    )
    returning id into v_merch_item_id;

    insert into public.reward_variants (
      item_id,
      sku,
      label,
      vc_price,
      status,
      received_qty
    )
    values (
      v_merch_item_id,
      'TEST-QA-HOODIE-M',
      'Medium (QA Sample)',
      100,
      'published',
      10
    )
    returning id into v_merch_variant_id;

    insert into public.stock_movements (
      variant_id,
      movement,
      quantity,
      actor_id
    )
    values (
      v_merch_variant_id,
      'receipt',
      10,
      v_staff_2
    );
  end if;

  -- 3. Seed a published sample future benefit item + benefit-scoped approved terms + variant
  if not exists (
    select 1 from public.reward_variants where sku = 'TEST-QA-MENTOR-SESSION'
  ) then
    insert into public.reward_items (
      name,
      description,
      kind,
      status,
      provider_confirmed_by,
      provider_confirmed_at,
      created_by
    )
    values (
      '1-on-1 Architecture Review (QA Sample)',
      'Sample confirmed future benefit for QA & pilot verification. Retire before general launch.',
      'benefit',
      'draft',
      v_staff_2,
      now(),
      v_staff_1
    )
    returning id into v_benefit_item_id;

    select coalesce(max(version_number), 0) + 1 into v_next_version
    from public.reward_offer_terms;

    insert into public.reward_offer_terms (
      version_number,
      status,
      hold_duration,
      collection_window,
      cancellation_terms,
      exchange_rules,
      benefit_item_id,
      drafted_by,
      approved_by,
      approved_at
    )
    values (
      v_next_version,
      'approved',
      interval '7 days',
      'Schedule within 14 days of reservation confirmation (QA Sample)',
      'Free cancellation up to 24 hours before session.',
      'One reschedule permitted within 14 days.',
      v_benefit_item_id,
      v_staff_1,
      v_staff_2,
      now()
    )
    returning id into v_benefit_terms_id;

    update public.reward_items
    set status = 'published',
        offer_terms_id = v_benefit_terms_id
    where id = v_benefit_item_id;

    insert into public.reward_variants (
      item_id,
      sku,
      label,
      vc_price,
      status,
      received_qty
    )
    values (
      v_benefit_item_id,
      'TEST-QA-MENTOR-SESSION',
      '30-min Slot (QA Sample)',
      150,
      'published',
      5
    )
    returning id into v_benefit_variant_id;

    insert into public.stock_movements (
      variant_id,
      movement,
      quantity,
      actor_id
    )
    values (
      v_benefit_variant_id,
      'receipt',
      5,
      v_staff_2
    );
  end if;

  -- 4. Seed an approved launch calendar for F29 (Programme Health) if none exists
  select id into v_cohort_id
  from public.cohorts
  where status <> 'draft'
  order by intake_number asc, created_at asc
  limit 1;

  if v_cohort_id is null then
    select id into v_cohort_id
    from public.cohorts
    order by created_at asc
    limit 1;
  end if;

  if v_cohort_id is not null and not exists (
    select 1
    from public.cohort_calendar_versions
    where cohort_id = v_cohort_id
      and status = 'approved'
  ) then
    select coalesce(max(version_number), 0) + 1 into v_cal_version
    from public.cohort_calendar_versions
    where cohort_id = v_cohort_id;

    insert into public.cohort_calendar_versions (
      cohort_id,
      version_number,
      status,
      start_date,
      timezone,
      change_reason,
      drafted_by,
      approved_by,
      approved_at
    )
    values (
      v_cohort_id,
      v_cal_version,
      'approved',
      date '2026-12-01',
      'Asia/Kolkata',
      'QA/Pilot approved launch calendar (safe to supersede/replace before general launch)',
      v_staff_1,
      v_staff_2,
      now()
    );
  end if;

  -- 5. Seed sample published items for F28 (/admin/content)
  if not exists (
    select 1 from public.content_items where slug = 'qa-sample-welcome-guide'
  ) then
    insert into public.content_items (
      slug,
      kind,
      audience,
      cohort_id,
      owner_id,
      status,
      first_published_at
    )
    values (
      'qa-sample-welcome-guide',
      'resource',
      'public',
      null,
      v_staff_1,
      'published',
      now()
    )
    returning id into v_content_public_id;

    insert into public.content_versions (
      content_item_id,
      version_number,
      status,
      title,
      body,
      change_summary,
      drafted_by,
      published_by,
      published_at
    )
    values (
      v_content_public_id,
      1,
      'published',
      'Cohort Engineering Handbook (QA Sample)',
      'Sample public resource published for QA verification of /admin/content and public search. Withdraw before general launch.',
      'Initial QA sample publication',
      v_staff_1,
      v_staff_2,
      now()
    );
  end if;

  if v_cohort_id is not null and not exists (
    select 1 from public.content_items where slug = 'qa-sample-cohort-kickoff'
  ) then
    insert into public.content_items (
      slug,
      kind,
      audience,
      cohort_id,
      owner_id,
      status,
      first_published_at
    )
    values (
      'qa-sample-cohort-kickoff',
      'announcement',
      'cohort',
      v_cohort_id,
      v_staff_1,
      'published',
      now()
    )
    returning id into v_content_cohort_id;

    insert into public.content_versions (
      content_item_id,
      version_number,
      status,
      title,
      body,
      change_summary,
      drafted_by,
      published_by,
      published_at
    )
    values (
      v_content_cohort_id,
      1,
      'published',
      'Cohort Kickoff Checklist (QA Sample)',
      'Sample cohort-only announcement published for QA verification of audience boundaries. Withdraw before general launch.',
      'Initial QA sample publication',
      v_staff_1,
      v_staff_2,
      now()
    );
  end if;
end;
$$;
