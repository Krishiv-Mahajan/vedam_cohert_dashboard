-- Fix Journey 7 (#233): Allow platform_admin to propose future benefits
-- alongside rewards_custodian and finance_lead (matching canAccessRewardsAdmin).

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
  v_actor uuid := private.require_role(
    array['rewards_custodian', 'finance_lead', 'platform_admin']::public.app_role[]
  );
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
