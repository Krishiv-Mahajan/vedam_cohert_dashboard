-- Read-only rollup under caller RLS. Text preserves bigint precision in JS.
create function public.get_inventory_item_totals(p_item_id uuid)
returns table(received text,reserved text,fulfilled text,quarantined text,available text)
language sql stable security invoker set search_path=''
as $$
 select sum(v.received_qty)::text,sum(v.reserved_qty)::text,sum(v.fulfilled_qty)::text,
   sum(v.quarantined_qty)::text,sum(v.available_qty)::text
 from public.reward_items i join public.reward_variants v on v.item_id=i.id
 where i.id=p_item_id and i.kind='merchandise'
   and private.has_role(array['rewards_custodian','finance_lead']::public.app_role[])
 group by i.id;
$$;
revoke all on function public.get_inventory_item_totals(uuid) from public,anon;
grant execute on function public.get_inventory_item_totals(uuid) to authenticated;
