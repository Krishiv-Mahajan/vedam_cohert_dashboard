-- Expose only a boolean availability gate to the reservation owner or inventory staff.
-- Private count evidence, adjustment reasons and other members' reservations stay scoped.
create function private.get_reservation_stock_suspension(p_reservation_id uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_actor uuid:=(select auth.uid());v_reservation public.reward_reservations;v_blocked boolean;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='42501';end if;
 select * into v_reservation from public.reward_reservations where id=p_reservation_id
 and (user_id=v_actor or private.has_role(array['rewards_custodian','finance_lead']::public.app_role[]));
 if v_reservation.id is null then raise exception 'Reservation unavailable' using errcode='42501';end if;
 select coalesce(bool_or(reconciliation_blocked),false) into v_blocked from public.reward_variants
 where id in(v_reservation.variant_id,coalesce(v_reservation.substitute_variant_id,v_reservation.variant_id));
 return v_blocked;
end;$$;
create function public.get_reservation_stock_suspension(p_reservation_id uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select private.get_reservation_stock_suspension(p_reservation_id);
$$;
revoke all on function private.get_reservation_stock_suspension(uuid) from public,anon;
revoke all on function public.get_reservation_stock_suspension(uuid) from public,anon;
grant execute on function private.get_reservation_stock_suspension(uuid) to authenticated;
grant execute on function public.get_reservation_stock_suspension(uuid) to authenticated;
