-- The member's held variant remains the substitution gate even when the
-- catalogue hides its metadata. Reuse the existing reservation read boundary.
create function private.get_original_reservation_stock_suspension(p_reservation_id uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.get_reservation_stock_suspension(p_reservation_id);
  return (
    select v.reconciliation_blocked
    from public.reward_reservations r
    join public.reward_variants v on v.id = r.variant_id
    where r.id = p_reservation_id
  );
end;
$$;

create function public.get_original_reservation_stock_suspension(p_reservation_id uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select private.get_original_reservation_stock_suspension(p_reservation_id);
$$;
revoke all on function private.get_original_reservation_stock_suspension(uuid) from public, anon;
revoke all on function public.get_original_reservation_stock_suspension(uuid) from public, anon;
grant execute on function private.get_original_reservation_stock_suspension(uuid) to authenticated;
grant execute on function public.get_original_reservation_stock_suspension(uuid) to authenticated;
