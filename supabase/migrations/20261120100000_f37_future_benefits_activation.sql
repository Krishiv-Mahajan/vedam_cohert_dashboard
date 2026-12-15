-- ---------------------------------------------------------------------------
-- Migration: 20261120100000_f37_future_benefits_activation.sql
-- Module 6: Wallets, Rewards, Inventory and Procurement
-- Feature F37: Activate Future Benefits (R37 / S12 / W09 / W12)
--
-- Invariants:
--   1. Future offers start disabled (draft/proposed) until provider rights,
--      capacity, and approved terms are confirmed.
--   2. Core learning cannot be gated behind VC.
--   3. Sponsor involvement never changes contribution scoring independence.
--   4. Cancellation restores original VC; replacement requires member agreement.
--   5. An unconfirmed conference pass cannot be reserved.
--   6. Published seat count cannot exceed confirmed allotment.
--   7. Provider failure produces a traceable refund with append-only ledger entries.
--   8. Decision D05 fails closed: publication is blocked without approved terms
--      and resolved D05 policy.
-- ---------------------------------------------------------------------------

-- Index enhancements for benefit queries and reservations
create index if not exists reward_items_kind_status_idx
  on public.reward_items (kind, status);

create index if not exists reward_reservations_variant_status_idx
  on public.reward_reservations (variant_id, status);

-- Governance read policies for full auditability
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'reward_items'
      and policyname = 'reward items: governance read all'
  ) then
    create policy "reward items: governance read all"
      on public.reward_items for select to authenticated
      using (private.has_role(array['governance']::public.app_role[]));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'reward_variants'
      and policyname = 'reward variants: governance read all'
  ) then
    create policy "reward variants: governance read all"
      on public.reward_variants for select to authenticated
      using (private.has_role(array['governance']::public.app_role[]));
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'reward_reservations'
      and policyname = 'reservations: governance read'
  ) then
    create policy "reservations: governance read"
      on public.reward_reservations for select to authenticated
      using (private.has_role(array['governance']::public.app_role[]));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Command RPC: Propose a Future Benefit (F37 Step 1)
-- ---------------------------------------------------------------------------
create or replace function public.propose_future_benefit(
  p_name text,
  p_description text,
  p_sku text,
  p_label text,
  p_vc_price integer,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_item_id uuid;
  v_variant_id uuid;
begin
  if p_name is null or char_length(trim(p_name)) < 1 or char_length(p_name) > 200 then
    raise exception 'Benefit name must be between 1 and 200 characters' using errcode = '22023';
  end if;

  if p_sku is null or char_length(trim(p_sku)) < 1 or char_length(p_sku) > 64 then
    raise exception 'SKU must be between 1 and 64 characters' using errcode = '22023';
  end if;

  if p_label is null or char_length(trim(p_label)) < 1 or char_length(p_label) > 100 then
    raise exception 'Variant label must be between 1 and 100 characters' using errcode = '22023';
  end if;

  if p_vc_price is null or p_vc_price <= 0 then
    raise exception 'VC price must be greater than zero' using errcode = '22023';
  end if;

  -- Create benefit item in proposed status (disabled)
  insert into public.reward_items (
    name, description, kind, status, created_by
  )
  values (
    trim(p_name), trim(p_description), 'benefit', 'proposed', v_actor
  )
  returning id into v_item_id;

  -- Create child variant in draft status with 0 initial stock
  insert into public.reward_variants (
    item_id, sku, label, vc_price, status, received_qty
  )
  values (
    v_item_id, trim(p_sku), trim(p_label), p_vc_price, 'draft', 0
  )
  returning id into v_variant_id;

  -- Record audit trail
  perform private.record_audit(
    'rewards.benefit.proposed', 'reward_items', v_item_id, null, p_notes,
    null, jsonb_build_object(
      'variant_id', v_variant_id,
      'sku', p_sku,
      'vc_price', p_vc_price
    )
  );

  return jsonb_build_object(
    'item_id', v_item_id,
    'variant_id', v_variant_id,
    'status', 'proposed'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Command RPC: Confirm Provider Rights and Capacity (F37 Step 2)
-- ---------------------------------------------------------------------------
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
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_item public.reward_items;
  v_variant public.reward_variants;
begin
  if p_allotment_qty is null or p_allotment_qty <= 0 then
    raise exception 'Confirmed allotment must be greater than zero' using errcode = '22023';
  end if;

  if p_notes is null or char_length(trim(p_notes)) < 3 then
    raise exception 'Confirmation requires substantive provider verification notes' using errcode = '22023';
  end if;

  -- Lock item and variant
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

  -- Update reward item with confirmed provider details
  update public.reward_items
  set provider_confirmed_by = v_actor,
      provider_confirmed_at = now(),
      status = 'confirmed'
  where id = p_item_id;

  -- Credit confirmed capacity into stock and mark variant confirmed
  update public.reward_variants
  set received_qty = received_qty + p_allotment_qty,
      status = 'confirmed'
  where id = p_variant_id;

  -- Record stock movement
  insert into public.stock_movements (
    variant_id, movement, quantity, actor_id
  )
  values (
    p_variant_id, 'receipt', p_allotment_qty, v_actor
  );

  -- Record audit trail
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

-- ---------------------------------------------------------------------------
-- Command RPC: Publish Future Benefit Offer (F37 Step 3 & 4)
-- ---------------------------------------------------------------------------
create or replace function public.publish_future_benefit(
  p_item_id uuid,
  p_offer_terms_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
  v_variant_count integer;
begin
  -- Assert Decision D05 is resolved before publication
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

  -- Check all variants have prices
  select count(*) into v_variant_count
  from public.reward_variants
  where item_id = p_item_id and (vc_price is null or vc_price <= 0);

  if v_variant_count > 0 then
    raise exception 'All variants must have a valid positive VC price before publication' using errcode = '22023';
  end if;

  -- Update item
  update public.reward_items
  set offer_terms_id = p_offer_terms_id,
      status = 'published'
  where id = p_item_id;

  -- Update variants
  update public.reward_variants
  set status = 'published'
  where item_id = p_item_id;

  -- Record audit trail
  perform private.record_audit(
    'rewards.benefit.published', 'reward_items', p_item_id, null, null,
    null, jsonb_build_object('terms_id', p_offer_terms_id)
  );

  return jsonb_build_object(
    'item_id', p_item_id,
    'status', 'published',
    'terms_id', p_offer_terms_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Command RPC: Process Benefit Provider Failure & Traceable Refund (F37 Step 5)
-- ---------------------------------------------------------------------------
create or replace function public.process_benefit_provider_failure(
  p_reservation_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian', 'finance_lead']::public.app_role[]);
  v_reservation public.reward_reservations;
  v_refund_tx uuid;
begin
  if p_reason is null or char_length(trim(p_reason)) < 5 or char_length(p_reason) > 2000 then
    raise exception 'Provider failure reason must be between 5 and 2000 characters' using errcode = '22023';
  end if;

  select * into v_reservation from public.reward_reservations where id = p_reservation_id for update;
  if v_reservation.id is null then
    raise exception 'Reservation % not found', p_reservation_id using errcode = 'P0002';
  end if;

  if v_reservation.status in ('reserved', 'ready_for_collection') then
    -- Unfulfilled reservation: release VC hold and return unit to inventory
    perform public.release_reservation(p_reservation_id, 'failed', 'Provider failure: ' || trim(p_reason));

    return jsonb_build_object(
      'reservation_id', p_reservation_id,
      'outcome', 'released_and_failed',
      'hold_status', 'released',
      'reason', p_reason
    );
  elsif v_reservation.status = 'fulfilled' then
    -- Fulfilled redemption: execute traceable refund through finance lead
    -- Note: Separation of duties in refund_redemption requires finance_lead and actor <> user_id and actor <> fulfilled_by
    v_refund_tx := public.refund_redemption(
      p_reservation_id,
      'not_recoverable',
      'Provider failure: ' || trim(p_reason)
    );

    return jsonb_build_object(
      'reservation_id', p_reservation_id,
      'outcome', 'refunded',
      'refund_transaction_id', v_refund_tx,
      'disposition', 'not_recoverable',
      'reason', p_reason
    );
  else
    raise exception 'Reservation is already closed with status %', v_reservation.status using errcode = '22023';
  end if;
end;
$$;

-- Grant execution to authenticated users (role checked inside each function)
grant execute on function public.propose_future_benefit(text, text, text, text, integer, text) to authenticated;
grant execute on function public.confirm_future_benefit(uuid, uuid, integer, text) to authenticated;
grant execute on function public.publish_future_benefit(uuid, uuid) to authenticated;
grant execute on function public.process_benefit_provider_failure(uuid, text) to authenticated;
