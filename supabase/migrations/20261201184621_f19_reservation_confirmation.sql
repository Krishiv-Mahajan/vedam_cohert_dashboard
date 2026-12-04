-- F19 confirmation protects the reviewed price/terms and makes concurrent
-- retries of the same intent return one receipt. Existing reserve_reward owns
-- eligibility, stock/VC holds and audit writes; there are no direct app writes.
create function private.reserve_reward_confirmed(
  p_variant_id uuid, p_request_id text, p_expected_snapshot jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_existing public.reward_reservations;
  v_variant public.reward_variants;
  v_item public.reward_items;
  v_terms public.reward_offer_terms;
  v_snapshot jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_request_id is null or char_length(p_request_id) not between 8 and 128
    or p_variant_id is null or p_expected_snapshot is null
    or jsonb_typeof(p_expected_snapshot) <> 'object'
    or octet_length(p_expected_snapshot::text) > 65536 then
    raise exception 'Invalid reservation confirmation' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('reward-confirm:' || p_request_id, 0));
  select * into v_existing from public.reward_reservations where request_id = p_request_id;
  if v_existing.id is not null then
    if v_existing.user_id <> v_actor then
      raise exception 'Request unavailable' using errcode = '42501';
    end if;
    if v_existing.variant_id <> p_variant_id or v_existing.terms_snapshot <> p_expected_snapshot then
      raise exception 'Request intent changed' using errcode = 'P1902';
    end if;
    return v_existing.id;
  end if;

  -- Same stock-first ordering as reserve_reward. Shared locks keep the exact
  -- item/terms reviewed here stable until the delegated command completes.
  select * into v_variant from public.reward_variants where id = p_variant_id for update;
  select * into v_item from public.reward_items where id = v_variant.item_id for share;
  select * into v_terms from public.reward_offer_terms where id = v_item.offer_terms_id for share;
  if v_variant.id is null or v_variant.status <> 'published'
    or v_item.status <> 'published' or v_terms.id is null or v_terms.status <> 'approved'
    or (v_item.kind = 'benefit' and v_item.provider_confirmed_by is null) then
    raise exception 'Reward unavailable' using errcode = 'P1901';
  end if;
  v_snapshot := jsonb_build_object(
    'item', v_item.name, 'variant', v_variant.label, 'vc_price', v_variant.vc_price,
    'terms_version', v_terms.version_number, 'hold_duration', v_terms.hold_duration::text,
    'collection_window', v_terms.collection_window, 'cancellation_terms', v_terms.cancellation_terms,
    'exchange_rules', v_terms.exchange_rules
  );
  if v_snapshot <> p_expected_snapshot then
    raise exception 'Reward details changed' using errcode = 'P1901';
  end if;
  perform 1 from public.policy_decisions where code = 'D05' for share;
  perform private.assert_decision_resolved('D05');
  return public.reserve_reward(p_variant_id, p_request_id);
end;
$$;
revoke all on function private.reserve_reward_confirmed(uuid, text, jsonb) from public, anon;
grant execute on function private.reserve_reward_confirmed(uuid, text, jsonb) to authenticated;

create function public.reserve_reward_confirmed(
  p_variant_id uuid, p_request_id text, p_expected_snapshot jsonb
)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.reserve_reward_confirmed(p_variant_id, p_request_id, p_expected_snapshot);
$$;
revoke all on function public.reserve_reward_confirmed(uuid, text, jsonb) from public, anon;
grant execute on function public.reserve_reward_confirmed(uuid, text, jsonb) to authenticated;
