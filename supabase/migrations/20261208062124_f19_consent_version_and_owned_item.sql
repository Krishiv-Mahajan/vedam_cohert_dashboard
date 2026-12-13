-- Apply in timestamp order after 20261205061756. Earlier applied migrations
-- are immutable; application/RPC signatures must be deployed with this chain.
alter table public.reward_reservations add column substitute_consent_version integer not null default 0
  check (substitute_consent_version >= 0);
drop function public.agree_to_substitute(uuid,uuid);
create function public.agree_to_substitute(p_reservation_id uuid,p_substitute_variant_id uuid,p_expected_consent_version integer default null)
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
  if p_expected_consent_version is null or p_expected_consent_version < 0 then
    raise exception 'Refresh and reconfirm the current agreement' using errcode='P4006';
  end if;
  -- A retry is valid only for the immediately committed transition, never A -> B -> retry A.
  if v_reservation.substitute_consent_version::bigint = p_expected_consent_version::bigint + 1
    and v_reservation.substitute_variant_id = p_substitute_variant_id then return; end if;
  if v_reservation.substitute_consent_version <> p_expected_consent_version then
    raise exception 'Substitute consent changed; refresh and reconfirm' using errcode='P4006';
  end if;
  perform 1 from public.reward_variants where id in(v_reservation.variant_id,p_substitute_variant_id) order by id for update;
  if v_reservation.expires_at <= clock_timestamp() then
    raise exception 'Reservation expired; release its hold' using errcode='P4002';
  end if;
  select * into v_original from public.reward_variants where id=v_reservation.variant_id;
  select * into v_substitute from public.reward_variants where id=p_substitute_variant_id;
  if v_substitute.id is null or v_substitute.item_id is distinct from v_original.item_id
    or v_substitute.status <> 'published'
    or (v_substitute.id <> v_original.id and v_substitute.available_qty < 1) then
    raise exception 'Substitute unavailable' using errcode='P4004';
  end if;
  if v_reservation.substitute_variant_id=p_substitute_variant_id then return; end if;
  update public.reward_reservations set substitute_variant_id=p_substitute_variant_id,substitute_agreed_at=clock_timestamp(),substitute_consent_version=substitute_consent_version+1 where id=p_reservation_id;
  perform private.record_audit('rewards.reservation.substitute_agreed','reward_reservations',p_reservation_id,
    null,null,null,jsonb_build_object('previous_variant',v_reservation.substitute_variant_id,'variant',p_substitute_variant_id),v_reservation.request_id);
end;
$$;


revoke all on function public.agree_to_substitute(uuid,uuid,integer) from public,anon;
grant execute on function public.agree_to_substitute(uuid,uuid,integer) to authenticated,service_role;

-- Reveal only the original item's identifier to its reservation owner. Catalogue
-- reads still use member RLS; no retired option metadata is exposed to peers.
create function public.get_owned_reservation_item(p_reservation_id uuid)
returns uuid language sql stable security definer set search_path = ''
as $$
  select v.item_id from public.reward_reservations r
  join public.reward_variants v on v.id = r.variant_id
  where r.id = p_reservation_id and r.user_id = (select auth.uid())
$$;
revoke all on function public.get_owned_reservation_item(uuid) from public,anon;
grant execute on function public.get_owned_reservation_item(uuid) to authenticated;
