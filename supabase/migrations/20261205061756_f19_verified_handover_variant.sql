-- Require the custodian's rendered option under the reservation lock.
-- Replace the old signature: omitted/null verified IDs fail closed (no bypass).
drop function public.fulfill_reservation(uuid,text,boolean);
create function public.fulfill_reservation(
  p_reservation_id uuid,
  p_verification_note text,
  p_member_acknowledged boolean,
  p_verified_variant_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian']::public.app_role[]);
  v_reservation public.reward_reservations;
  v_hold public.vc_holds;
  v_fulfilled_variant uuid;
  v_debit uuid;
  v_substitute public.reward_variants;
begin
  select * into v_reservation from public.reward_reservations where id = p_reservation_id for update;

  if v_reservation.id is null then
    raise exception 'Reservation unavailable' using errcode = 'P4001';
  end if;

  if v_reservation.user_id = v_actor then
    raise exception 'Independent custodian required' using errcode = '42501';
  end if;
  if p_member_acknowledged is not true or p_verification_note is null
    or char_length(btrim(p_verification_note)) not between 1 and 1000 then
    raise exception 'Verified member acknowledgment and note required' using errcode = '22023';
  end if;
  -- The rendered form's verified option is an optimistic concurrency token.
  -- A committed retry must match the actual issued option, never a fresh choice.
  v_fulfilled_variant := case when v_reservation.status='fulfilled'
    then v_reservation.fulfilled_variant_id
    else coalesce(v_reservation.substitute_variant_id,v_reservation.variant_id) end;
  if p_verified_variant_id is null or p_verified_variant_id is distinct from v_fulfilled_variant then
    raise exception 'Verified handover option changed; refresh and reconfirm' using errcode='P4005';
  end if;
  if v_reservation.status = 'fulfilled' then
    select debit_transaction_id into v_debit from public.vc_holds
      where reservation_id = p_reservation_id and status = 'converted';
    if v_debit is null then
      raise exception 'Hold state requires reconciliation' using errcode = 'P4003';
    end if;
    return v_debit;
  end if;
  if v_reservation.status not in ('reserved', 'ready_for_collection') then
    raise exception 'Reservation state changed' using errcode = 'P4001';
  end if;

  -- Same lock order as reserve_reward: stock rows, then wallet.
  perform 1 from public.reward_variants
  where id in (v_reservation.variant_id, v_fulfilled_variant)
  order by id
  for update;
  perform 1 from public.wallets where id = v_reservation.wallet_id for update;

  select * into v_hold from public.vc_holds where reservation_id = p_reservation_id for update;

  if v_reservation.expires_at <= clock_timestamp() then
    raise exception 'Reservation expired; release its hold' using errcode = 'P4002';
  end if;
  if v_hold.id is null or v_hold.status <> 'active' or v_hold.amount <> v_reservation.vc_price then
    raise exception 'Hold state requires reconciliation' using errcode = 'P4003';
  end if;
  if v_fulfilled_variant <> v_reservation.variant_id then
    select * into v_substitute from public.reward_variants where id = v_fulfilled_variant;
    if v_reservation.substitute_agreed_at is null or v_substitute.item_id is distinct from
      (select item_id from public.reward_variants where id = v_reservation.variant_id)
      or v_substitute.status <> 'published' or v_substitute.available_qty < 1 then
      raise exception 'Agreed substitute unavailable' using errcode = 'P4004';
    end if;
  end if;

  insert into public.vc_transactions (wallet_id, amount, kind, reservation_id, created_by)
  values (v_reservation.wallet_id, -v_reservation.vc_price, 'redemption_debit', p_reservation_id, v_actor)
  returning id into v_debit;

  update public.vc_holds
  set status = 'converted', debit_transaction_id = v_debit, closed_at = now()
  where id = v_hold.id;

  if v_fulfilled_variant = v_reservation.variant_id then
    update public.reward_variants
    set reserved_qty = reserved_qty - 1, fulfilled_qty = fulfilled_qty + 1
    where id = v_reservation.variant_id;
  else
    update public.reward_variants set reserved_qty = reserved_qty - 1 where id = v_reservation.variant_id;
    update public.reward_variants set fulfilled_qty = fulfilled_qty + 1 where id = v_fulfilled_variant;

    insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
    values (v_reservation.variant_id, 'reservation_release', 1, p_reservation_id, v_actor);
  end if;

  insert into public.stock_movements (variant_id, movement, quantity, reservation_id, actor_id)
  values (v_fulfilled_variant, 'fulfillment', 1, p_reservation_id, v_actor);

  update public.reward_reservations
  set status = 'fulfilled',
      fulfilled_variant_id = v_fulfilled_variant,
      fulfilled_by = v_actor,
      fulfilled_at = now(),
      member_acknowledged_at = now(),
      verification_note = btrim(p_verification_note)
  where id = p_reservation_id;

  perform private.record_audit(
    'rewards.reservation.fulfilled', 'reward_reservations', p_reservation_id, null, btrim(p_verification_note),
    null, jsonb_build_object('vc_debit', v_reservation.vc_price), v_reservation.request_id
  );

  return v_debit;
end;
$$;

revoke all on function public.fulfill_reservation(uuid,text,boolean,uuid) from public,anon;
grant execute on function public.fulfill_reservation(uuid,text,boolean,uuid) to authenticated,service_role;
