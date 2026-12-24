-- Fix Journey 7: Allow platform_admin alongside rewards_custodian and finance_lead
-- in confirm_future_benefit and publish_future_benefit (matching canAccessRewardsAdmin).

create or replace function public.confirm_future_benefit(
  p_item_id uuid,
  p_variant_id uuid,
  p_allotment_qty integer,
  p_notes text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead', 'platform_admin']::public.app_role[]);
  v_item public.reward_items;
  v_variant public.reward_variants;
begin
  if p_allotment_qty is null or p_allotment_qty <= 0 then
    raise exception 'Confirmed allotment must be greater than zero' using errcode = '22023';
  end if;

  if p_notes is null or char_length(trim(p_notes)) < 3 then
    raise exception 'Confirmation requires substantive provider verification notes' using errcode = '22023';
  end if;

  select * into v_item from public.reward_items where id = p_item_id for update;
  if v_item.id is null then
    raise exception 'Reward item % not found', p_item_id using errcode = 'P0002';
  end if;

  if v_item.kind <> 'benefit' then
    raise exception 'Item is %; only benefits can undergo provider confirmation', v_item.kind using errcode = '22023';
  end if;

  if v_item.status not in ('draft', 'proposed') then
    raise exception 'Item status is %; only draft or proposed benefits can be confirmed', v_item.status using errcode = '22023';
  end if;

  select * into v_variant from public.reward_variants where id = p_variant_id and item_id = p_item_id for update;
  if v_variant.id is null then
    raise exception 'Variant % not found for item %', p_variant_id, p_item_id using errcode = 'P0002';
  end if;

  update public.reward_items
  set provider_confirmed_by = v_actor,
      provider_confirmed_at = now(),
      status = 'confirmed'
  where id = p_item_id;

  update public.reward_variants
  set received_qty = received_qty + p_allotment_qty,
      status = 'confirmed'
  where id = p_variant_id;

  insert into public.stock_movements (
    variant_id, movement, quantity, actor_id
  )
  values (
    p_variant_id, 'receipt', p_allotment_qty, v_actor
  );

  perform private.record_audit(
    'rewards.benefit.confirmed', 'reward_items', p_item_id, null, p_notes,
    null, jsonb_build_object(
      'variant_id', p_variant_id,
      'allotment_qty', p_allotment_qty,
      'new_received_qty', v_variant.received_qty + p_allotment_qty
    )
  );

  return jsonb_build_object(
    'item_id', p_item_id,
    'variant_id', p_variant_id,
    'status', 'confirmed',
    'allotment_qty', p_allotment_qty,
    'available_qty', v_variant.received_qty + p_allotment_qty - v_variant.reserved_qty - v_variant.fulfilled_qty - v_variant.quarantined_qty
  );
end;
$$;

create or replace function public.publish_future_benefit(
  p_item_id uuid, p_offer_terms_id uuid, p_expected_options jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
  v_options jsonb;
  v_ready boolean;
begin
  perform private.require_role(array['rewards_custodian', 'finance_lead', 'platform_admin']::public.app_role[]);
  perform private.assert_decision_resolved('D05');

  select * into v_item from public.reward_items where id = p_item_id and kind = 'benefit' for update;
  if not found then raise exception 'Benefit unavailable' using errcode = 'P0002'; end if;
  select * into v_terms from public.reward_offer_terms where id = p_offer_terms_id for update;
  if v_terms.benefit_item_id is not null and v_terms.benefit_item_id <> p_item_id then
    raise exception 'Terms belong to another benefit' using errcode='22023';
  end if;
  if v_terms.status is distinct from 'approved' or btrim(v_terms.collection_window) = ''
    or btrim(v_terms.cancellation_terms) = '' or btrim(v_terms.exchange_rules) = '' then
    raise exception 'Publication requires complete, approved offer terms' using errcode = '22023';
  end if;

  perform 1 from public.reward_variants where item_id = p_item_id order by id for update nowait;
  select jsonb_object_agg(id,jsonb_build_object(
    'sku',sku,'label',label,'vc_price',vc_price,'available_qty',available_qty)),
    bool_and(status = 'confirmed' and available_qty > 0 and not reconciliation_blocked and vc_price > 0 and vc_price is not null)
  into v_options,v_ready
  from public.reward_variants where item_id = p_item_id;

  if v_options is null or v_options is distinct from p_expected_options then
    raise exception 'Benefit options changed; refresh and review' using errcode = 'P3701';
  end if;
  if v_item.status = 'published' and v_item.offer_terms_id = p_offer_terms_id then
    return jsonb_build_object('item_id',p_item_id,'status','published','terms_id',p_offer_terms_id);
  end if;
  if v_item.status <> 'confirmed' or v_item.provider_confirmed_at is null or v_ready is distinct from true then
    raise exception 'Publication requires confirmed provider rights and available options' using errcode = '22023';
  end if;
  return private.publish_future_benefit(p_item_id,p_offer_terms_id);
end;
$$;

create or replace function private.publish_future_benefit(
  p_item_id uuid,
  p_offer_terms_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead', 'platform_admin']::public.app_role[]);
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
  v_variant_count integer;
begin
  perform private.assert_decision_resolved('D05');

  select * into v_item from public.reward_items where id = p_item_id for update;
  if v_item.id is null then
    raise exception 'Reward item % not found', p_item_id using errcode = 'P0002';
  end if;

  if v_item.kind <> 'benefit' then
    raise exception 'Item is not a benefit' using errcode = '22023';
  end if;

  if v_item.provider_confirmed_by is null or v_item.status <> 'confirmed' then
    raise exception 'Benefits need confirmed provider rights and capacity before publication' using errcode = '22023';
  end if;

  select * into v_terms from public.reward_offer_terms where id = p_offer_terms_id for update;
  if v_terms.id is null or v_terms.status <> 'approved' then
    raise exception 'Offers cannot be published without approved offer terms' using errcode = '22023';
  end if;

  select count(*) into v_variant_count
  from public.reward_variants
  where item_id = p_item_id and (vc_price is null or vc_price <= 0);

  if v_variant_count > 0 then
    raise exception 'All variants must have a valid positive VC price before publication' using errcode = '22023';
  end if;

  update public.reward_items
  set offer_terms_id = p_offer_terms_id,
      status = 'published'
  where id = p_item_id;

  update public.reward_variants
  set status = 'published'
  where item_id = p_item_id;

  perform private.record_audit(
    'rewards.benefit.published',
    'reward_items',
    p_item_id,
    null,
    'Published future benefit offer',
    null,
    jsonb_build_object('terms_id', p_offer_terms_id)
  );

  return jsonb_build_object(
    'item_id', p_item_id,
    'status', 'published',
    'terms_id', p_offer_terms_id
  );
end;
$$;
