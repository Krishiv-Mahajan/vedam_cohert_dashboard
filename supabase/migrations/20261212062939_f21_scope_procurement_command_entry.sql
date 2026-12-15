-- Scope the source lookup before the existing command can lock a finance row.
-- Keep the transactional implementation and public RPC signature intact.
alter function public.save_procurement_proposal(text,uuid,uuid,integer,text,jsonb) set schema private;
revoke all on function private.save_procurement_proposal(text,uuid,uuid,integer,text,jsonb)
  from public, anon, authenticated, service_role;

create function public.save_procurement_proposal(
  p_kind text, p_id uuid, p_parent uuid, p_expected integer, p_action text, p_fields jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_roles constant public.app_role[] := array['finance_lead','governance']::public.app_role[];
begin
  if not private.holds_any_role(v_roles) then
    raise exception 'Finance scope required' using errcode = '42501';
  end if;
  if p_kind = 'quote' or (p_kind = 'budget' and p_expected > 0) then
    if not exists (
      select 1 from public.budget_lines b
      where b.id = case when p_kind = 'quote' then p_parent else p_id end
        and private.has_role(v_roles, b.cohort_id)
    ) then
      raise exception 'Proposal unavailable or changed' using errcode = 'P7001';
    end if;
  end if;
  return private.save_procurement_proposal(p_kind,p_id,p_parent,p_expected,p_action,p_fields);
end;
$$;
revoke all on function public.save_procurement_proposal(text,uuid,uuid,integer,text,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.save_procurement_proposal(text,uuid,uuid,integer,text,jsonb)
  to authenticated;
