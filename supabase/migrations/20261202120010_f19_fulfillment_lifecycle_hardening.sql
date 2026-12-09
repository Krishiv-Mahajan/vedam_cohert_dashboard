-- PR4: preserve canonical lifecycle RPCs, harden atomic state checks and make
-- retried transitions idempotent. No schedule, new policy values or direct API
-- stock/ledger grants. The previously applied function definitions are untouched.
create or replace function public.mark_reservation_ready(p_reservation_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['rewards_custodian']::public.app_role[]);
  v_reservation public.reward_reservations;
begin
  select * into v_reservation from public.reward_reservations where id=p_reservation_id for update;
  if v_reservation.id is null then
    raise exception 'Reservation unavailable' using errcode='P4001';
  end if;
  if v_reservation.status not in ('reserved','ready_for_collection') then
    raise exception 'Reservation state changed' using errcode='P4001';
  end if;
  if v_reservation.expires_at <= clock_timestamp() then
    raise exception 'Reservation expired; release its hold' using errcode='P4002';
  end if;
  if v_reservation.status='ready_for_collection' then return; end if;
  update public.reward_reservations set status='ready_for_collection',ready_at=now() where id=p_reservation_id;
  perform private.record_audit('rewards.reservation.ready','reward_reservations',p_reservation_id,
    null,null,null,'{}'::jsonb,v_reservation.request_id);
end;
$$;

create or replace function public.agree_to_substitute(p_reservation_id uuid,p_substitute_variant_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_reservation public.reward_reservations;
  v_original public.reward_variants;
  v_substitute public.reward_variants;
begin
  if v_actor is null then raise exception 'Member required' using errcode='42501'; end if;
  select * into v_reservation from public.reward_reservations where id=p_reservation_id for update;
  if v_reservation.id is null or v_reservation.user_id is distinct from v_actor then
    raise exception 'Only the member can agree' using errcode='42501';
  end if;
  if v_reservation.status not in ('reserved','ready_for_collection') then
    raise exception 'Reservation state changed' using errcode='P4001';
  end if;
  if v_reservation.expires_at <= clock_timestamp() then
    raise exception 'Reservation expired; release its hold' using errcode='P4002';
  end if;
  perform 1 from public.reward_variants where id in(v_reservation.variant_id,p_substitute_variant_id) order by id for update;
  select * into v_original from public.reward_variants where id=v_reservation.variant_id;
  select * into v_substitute from public.reward_variants where id=p_substitute_variant_id;
  if v_substitute.id is null or v_substitute.item_id is distinct from v_original.item_id
    or v_substitute.status <> 'published'
    or (v_substitute.id <> v_original.id and v_substitute.available_qty < 1) then
    raise exception 'Substitute unavailable' using errcode='P4004';
  end if;
  if v_reservation.substitute_variant_id=p_substitute_variant_id then return; end if;
  update public.reward_reservations set substitute_variant_id=p_substitute_variant_id,substitute_agreed_at=now() where id=p_reservation_id;
  perform private.record_audit('rewards.reservation.substitute_agreed','reward_reservations',p_reservation_id,
    null,null,null,jsonb_build_object('previous_variant',v_reservation.substitute_variant_id,'variant',p_substitute_variant_id),v_reservation.request_id);
end;
$$;

create or replace function public.fulfill_reservation(
  p_reservation_id uuid,
  p_verification_note text,
  p_member_acknowledged boolean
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
    raise exception 'Reservation % not found', p_reservation_id;
  end if;

  if v_reservation.user_id = v_actor then
    raise exception 'Independent custodian required' using errcode = '42501';
  end if;
  if p_member_acknowledged is not true or p_verification_note is null
    or char_length(btrim(p_verification_note)) not between 1 and 1000 then
    raise exception 'Verified member acknowledgment and note required' using errcode = '22023';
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

  v_fulfilled_variant := coalesce(v_reservation.substitute_variant_id, v_reservation.variant_id);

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
      verification_note = p_verification_note
  where id = p_reservation_id;

  perform private.record_audit(
    'rewards.reservation.fulfilled', 'reward_reservations', p_reservation_id, null, p_verification_note,
    null, jsonb_build_object('vc_debit', v_reservation.vc_price), v_reservation.request_id
  );

  return v_debit;
end;
$$;


create or replace function public.release_reservation(p_reservation_id uuid,p_outcome public.reservation_status,p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_worker boolean := coalesce((select auth.jwt())->>'role'='service_role',false);
  v_reservation public.reward_reservations;
  v_hold public.vc_holds;
begin
  if p_outcome is null or p_outcome not in ('cancelled','expired','failed')
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then
    raise exception 'Release outcome and reason required' using errcode='22023';
  end if;
  if v_actor is null and not(v_worker and p_outcome='expired') then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  select * into v_reservation from public.reward_reservations where id=p_reservation_id for update;
  if v_reservation.id is null then raise exception 'Reservation unavailable' using errcode='42501'; end if;
  if p_outcome='expired' then
    if not(v_worker or private.has_role(array['rewards_custodian']::public.app_role[])) then
      raise exception 'Custodian required' using errcode='42501';
    end if;
    if v_reservation.expires_at > clock_timestamp() then
      raise exception 'Collection deadline has not passed' using errcode='P4002';
    end if;
  elsif p_outcome='cancelled' then
    if v_reservation.user_id is distinct from v_actor
      and not private.has_role(array['rewards_custodian']::public.app_role[]) then
      raise exception 'Member or custodian required' using errcode='42501';
    end if;
  else
    perform private.require_role(array['rewards_custodian']::public.app_role[]);
  end if;
  -- A retried close returns the recorded result without changing the reason or
  -- writing another stock movement/audit event. Other terminal states fail closed.
  if v_reservation.status=p_outcome then return; end if;
  if v_reservation.status not in ('reserved','ready_for_collection') then
    raise exception 'Reservation state changed' using errcode='P4001';
  end if;
  perform 1 from public.reward_variants where id=v_reservation.variant_id for update;
  perform 1 from public.wallets where id=v_reservation.wallet_id for update;
  select * into v_hold from public.vc_holds where reservation_id=p_reservation_id for update;
  if v_hold.id is null or v_hold.status <> 'active' or v_hold.amount <> v_reservation.vc_price then
    raise exception 'Hold state requires reconciliation' using errcode='P4003';
  end if;
  update public.vc_holds set status='released',closed_at=now() where id=v_hold.id;
  update public.reward_variants set reserved_qty=reserved_qty-1 where id=v_reservation.variant_id;
  insert into public.stock_movements(variant_id,movement,quantity,reservation_id,actor_id)
    values(v_reservation.variant_id,'reservation_release',1,p_reservation_id,v_actor);
  update public.reward_reservations set status=p_outcome,closed_at=now(),close_reason=btrim(p_reason) where id=p_reservation_id;
  perform private.record_audit('rewards.reservation.'||p_outcome::text,'reward_reservations',p_reservation_id,
    null,btrim(p_reason),null,'{}'::jsonb,v_reservation.request_id);
end;
$$;

revoke all on function public.mark_reservation_ready(uuid), public.agree_to_substitute(uuid,uuid),
 public.fulfill_reservation(uuid,text,boolean), public.release_reservation(uuid,public.reservation_status,text) from public,anon;
grant execute on function public.mark_reservation_ready(uuid), public.agree_to_substitute(uuid,uuid),
 public.fulfill_reservation(uuid,text,boolean), public.release_reservation(uuid,public.reservation_status,text) to authenticated,service_role;
