-- F33 preview needs identifier existence, not unrestricted catalogue/stock access.
-- The private definer is deliberately limited to caller-supplied keys and the
-- existing Imports capability (global admin/governance or matching curriculum).
create function private.inventory_import_existing_keys(
  p_cohort_id uuid, p_keys text[]
)
returns table (existing_key text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or p_cohort_id is null or not (
    private.has_role(array['platform_admin', 'governance']::public.app_role[])
    or private.has_role(array['curriculum_lead']::public.app_role[], p_cohort_id)
  ) then
    raise exception 'Inventory import access required' using errcode = '42501';
  end if;
  if p_keys is null or cardinality(p_keys) > 1000 or exists (
    select 1 from unnest(p_keys) k where k is null or length(k) not between 1 and 64
  ) then
    raise exception 'Invalid inventory import keys' using errcode = '22023';
  end if;
  return query
    select distinct k from unnest(p_keys) k
    where exists (
      select 1 from public.reward_variants v where v.sku = k or v.id::text = k
    );
end;
$$;
revoke all on function private.inventory_import_existing_keys(uuid, text[]) from public, anon;
grant execute on function private.inventory_import_existing_keys(uuid, text[]) to authenticated;

create function public.get_inventory_import_existing_keys(p_cohort_id uuid, p_keys text[])
returns table (existing_key text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.inventory_import_existing_keys(p_cohort_id, p_keys);
$$;
revoke all on function public.get_inventory_import_existing_keys(uuid, text[]) from public, anon;
grant execute on function public.get_inventory_import_existing_keys(uuid, text[]) to authenticated;
comment on function public.get_inventory_import_existing_keys(uuid, text[]) is
  'F33 authorized inventory preview: returns only requested existing SKU/UUID keys, never prices, stock, terms or writes.';
