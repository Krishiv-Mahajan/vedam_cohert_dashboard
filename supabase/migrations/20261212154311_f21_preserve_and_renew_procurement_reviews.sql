alter function public.revise_approval_request(uuid,text,text,jsonb,text) set schema private;
revoke all on function private.revise_approval_request(uuid,text,text,jsonb,text)
  from public,anon,authenticated,service_role;

create function public.revise_approval_request(
  p_request_id uuid,p_title text,p_summary text default null,p_payload jsonb default null,p_reason text default null
) returns uuid language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if exists (select 1 from private.procurement_review_snapshots where request_id=p_request_id) then
    raise exception 'Revise this linked request in Procurement' using errcode='42501';
  end if;
  return private.revise_approval_request(p_request_id,p_title,p_summary,p_payload,p_reason);
end;
$$;
revoke all on function public.revise_approval_request(uuid,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.revise_approval_request(uuid,text,text,jsonb,text) to authenticated;

create function private.procurement_review_matches(
  p_request public.approval_requests,p_budget public.budget_lines,p_quote public.quotes
) returns boolean language sql stable set search_path='' as $$
  select exists (
    select 1 from private.procurement_review_snapshots s
    where s.request_id=(p_request).id and s.request_version=(p_request).request_version
      and s.payload=(p_request).payload
      and case when (p_quote).id is null then
        s.payload=private.procurement_intent(p_budget,p_quote)
      else
        -- Parent saves also increment the revision when terms are unchanged.
        s.payload-'budget_revision'=private.procurement_intent(p_budget,p_quote)-'budget_revision'
      end
  )
$$;
revoke all on function private.procurement_review_matches(public.approval_requests,public.budget_lines,public.quotes)
  from public,anon,authenticated;

create or replace function private.save_procurement_proposal(
  p_kind text, p_id uuid, p_parent uuid, p_expected integer, p_action text, p_fields jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid;
  v_budget public.budget_lines;
  v_quote public.quotes;
  v_request public.approval_requests;
  v_request_id uuid;
  v_cohort uuid;
  v_kind public.approval_kind;
  v_table text;
  v_title text;
  v_amount numeric := 0;
  v_currency text;
  v_category public.budget_category;
  v_revision integer;
  v_intent jsonb;
  v_review_current boolean := false;
  v_renew boolean := false;
  v_items jsonb := '[]'::jsonb;
  v_item jsonb;
  v_name text;
  v_qty integer;
  v_price numeric;
begin
  if p_kind is null or p_kind not in ('budget', 'quote') or p_id is null
    or p_action is null or p_action not in ('save', 'submit', 'apply')
    or p_expected is null or p_expected < 0 or p_expected >= 2147483647
    or jsonb_typeof(p_fields) is distinct from 'object'
    or octet_length(p_fields::text) > 30000 then
    raise exception 'Invalid proposal command' using errcode = '22023';
  end if;

  -- Fail authorization before reading or locking a supplied source.
  if not private.holds_any_role(array['finance_lead','governance']::public.app_role[]) then
    raise exception 'Finance scope required' using errcode = '42501';
  end if;

  v_kind := p_kind::public.approval_kind;
  v_table := case when p_kind = 'budget' then 'budget_lines' else 'quotes' end;
  -- The parent row is always locked before a quote row or the F38 request.
  perform pg_advisory_xact_lock(hashtextextended(v_table || ':' || p_id::text, 0));
  select * into v_budget from public.budget_lines
    where id = case when p_kind = 'budget' then p_id else p_parent end for update;
  if p_kind = 'quote' then
    if v_budget.id is null then
      raise exception 'Proposal unavailable' using errcode = 'P7001';
    end if;
    v_actor := private.require_role(array['finance_lead','governance']::public.app_role[], v_budget.cohort_id);
    if v_budget.status = 'closed' then
      raise exception 'Proposal unavailable' using errcode = 'P7001';
    end if;
    select * into v_quote from public.quotes where id = p_id for update;
    if v_quote.id is not null and v_quote.budget_line_id <> v_budget.id then
      raise exception 'Proposal unavailable' using errcode = 'P7001';
    end if;
    v_revision := v_quote.proposal_revision;
    v_request_id := v_quote.approval_request_id;
    v_cohort := v_budget.cohort_id;
  else
    v_revision := v_budget.proposal_revision;
    v_request_id := v_budget.approval_request_id;
    if v_budget.id is null then
      v_cohort := (p_fields->>'cohortId')::uuid;
    else
      v_cohort := v_budget.cohort_id;
    end if;
  end if;
  v_actor := private.require_role(array['finance_lead','governance']::public.app_role[], v_cohort);

  if (p_kind = 'budget' and v_budget.id is not null and (
      v_budget.created_by <> v_actor and p_action <> 'apply'
      or v_revision is null or (v_budget.status = 'closed')
    )) or (p_kind = 'quote' and v_quote.id is not null and (
      v_quote.submitted_by <> v_actor and p_action <> 'apply'
      or v_revision is null
    )) or coalesce(v_revision, 0) <> p_expected then
    raise exception 'Proposal unavailable or changed' using errcode = 'P7001';
  end if;

  if v_request_id is not null then
    select * into v_request from public.approval_requests where id = v_request_id for update;
    if v_request.kind is distinct from v_kind or v_request.subject_table is distinct from v_table
      or v_request.subject_id is distinct from p_id or v_request.cohort_id is distinct from v_cohort
      or v_request.approver_role is distinct from 'finance_lead'
      or v_request.requested_by is distinct from
        (case when p_kind = 'budget' then v_budget.created_by else v_quote.submitted_by end)
      then raise exception 'Approval link is invalid' using errcode = 'P7002';
    end if;
    v_review_current := private.procurement_review_matches(v_request,v_budget,v_quote);
    v_renew := not v_review_current and v_request.status in ('submitted','approved','declined','withdrawn');
  end if;

  if p_action = 'apply' then
    if v_revision is null or v_request.status is distinct from 'approved'
      or not v_review_current
      or not private.is_approved_request(v_request_id, v_kind) then
      raise exception 'The current terms need exact approval' using errcode = 'P7002';
    end if;
    if p_kind = 'budget' then
      update public.budget_lines set status='approved', approved_amount=proposed_amount
        where id = p_id and status = 'proposed';
    else
      update public.quotes set status='approved' where id = p_id and status = 'submitted';
    end if;
    return p_id;
  end if;

  if (p_kind = 'budget' and v_budget.id is not null and v_budget.status <> 'proposed')
    or (p_kind = 'quote' and v_quote.status = 'approved' and (
      not v_renew or exists (select 1 from public.expenditures where quote_id=v_quote.id)
    ))
    or (v_request_id is not null and (p_action <> 'submit'
      or (v_request.status <> 'changes_requested' and not v_renew))) then
    raise exception 'Proposal cannot be edited in its current state' using errcode = 'P7001';
  end if;

  if p_kind = 'budget' then
    -- Session-linked legacy budgets stay read-only in this workspace.
    if v_budget.session_id is not null
      or jsonb_typeof(p_fields->'description') is distinct from 'string'
      or jsonb_typeof(p_fields->'category') is distinct from 'string'
      or jsonb_typeof(p_fields->'currency') is distinct from 'string'
      or (p_fields - array['description','category','currency','amount','cohortId']) <> '{}'::jsonb
      or (v_budget.id is not null and (p_fields->>'cohortId')::uuid is distinct from v_cohort) then
      raise exception 'Invalid budget fields' using errcode = '22023';
    end if;
    v_title := btrim(p_fields->>'description');
    v_currency := upper(btrim(p_fields->>'currency'));
    v_category := (p_fields->>'category')::public.budget_category;
    v_amount := private.procurement_money(p_fields->'amount');
    if v_title is null or char_length(v_title) not between 1 and 1000
      or v_currency is null or v_currency !~ '^[A-Z]{3}$' or v_category is null then
      raise exception 'Invalid budget fields' using errcode = '22023';
    end if;
    if v_budget.id is not null and v_currency is distinct from btrim(v_budget.currency)
      and exists (select 1 from public.quotes where budget_line_id = p_id) then
      raise exception 'Currency cannot change once quotes exist' using errcode = '22023';
    end if;
    if v_budget.id is null then
      insert into public.budget_lines (id, cohort_id, category, description, currency, proposed_amount, created_by, proposal_revision)
      values (p_id, v_cohort, v_category, v_title, v_currency, v_amount, v_actor, 1) returning * into v_budget;
    else
      update public.budget_lines set category=v_category, description=v_title, currency=v_currency,
        proposed_amount=v_amount, proposal_revision=v_revision+1 where id=p_id returning * into v_budget;
    end if;
  else
    if jsonb_typeof(p_fields->'vendor') is distinct from 'string'
      or (p_fields - array['vendor','items','basis']) <> '{}'::jsonb
      or jsonb_typeof(p_fields->'items') is distinct from 'array' then
      raise exception 'Invalid itemization' using errcode = '22023';
    end if;
    if (p_fields->'basis') is distinct from jsonb_build_object(
      'currency', btrim(v_budget.currency),
      'amount', v_budget.proposed_amount::text,
      'revision', v_budget.proposal_revision
    ) then
      raise exception 'Parent budget changed' using errcode = 'P7001';
    end if;
    v_title := btrim(p_fields->>'vendor');
    if v_title is null or char_length(v_title) not between 1 and 300
      or jsonb_array_length(p_fields->'items') not between 1 and 50 then
      raise exception 'Invalid quote fields' using errcode = '22023';
    end if;
    for v_item in select value from jsonb_array_elements(p_fields->'items') loop
      if jsonb_typeof(v_item) is distinct from 'object'
        or jsonb_typeof(v_item->'description') is distinct from 'string'
        or (v_item - array['description','quantity','unitPrice']) <> '{}'::jsonb
        or (v_item->>'quantity') is null or (v_item->>'quantity') !~ '^[1-9][0-9]{0,5}$' then
        raise exception 'Invalid quote line' using errcode = '22023';
      end if;
      v_name := btrim(v_item->>'description');
      if v_name is null or char_length(v_name) not between 1 and 300 then
        raise exception 'Invalid quote description' using errcode = '22023';
      end if;
      v_qty := (v_item->>'quantity')::integer;
      v_price := private.procurement_money(v_item->'unitPrice');
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'description', v_name, 'quantity', v_qty, 'unitPrice', v_price::text
      ));
      v_amount := v_amount + v_qty * v_price;
    end loop;
    if v_amount > 9999999999.99 then
      raise exception 'Quote total is too large' using errcode = '22023';
    end if;
    if v_quote.id is null then
      insert into public.quotes (id,budget_line_id,vendor,line_items,total_amount,currency,submitted_by,proposal_revision)
      values (p_id,p_parent,v_title,v_items,v_amount,v_budget.currency,v_actor,1) returning * into v_quote;
    else
      update public.quotes set vendor=v_title, line_items=v_items, total_amount=v_amount,
        currency=v_budget.currency, proposal_revision=v_revision+1 where id=p_id returning * into v_quote;
    end if;
  end if;

  if p_action = 'submit' then
    v_intent := private.procurement_intent(v_budget, v_quote);
    if v_renew then
      if v_request.status='submitted' then
        perform public.withdraw_approval_request(v_request_id,'Replaced after Procurement terms changed');
      end if;
      v_request_id := null;
    end if;
    if v_request_id is null then
      v_request_id := public.submit_approval_request(v_kind, left(v_title,200), null, v_cohort, v_intent, v_table, p_id);
    else
      perform private.revise_approval_request(v_request_id, left(v_title,200), null, v_intent, 'Updated procurement proposal');
    end if;
    insert into private.procurement_review_snapshots (request_id, request_version, payload)
    select id,request_version,v_intent from public.approval_requests where id=v_request_id;
    if p_kind = 'budget' then
      update public.budget_lines set approval_request_id=v_request_id where id=p_id;
    else
      update public.quotes set approval_request_id=v_request_id, status='submitted' where id=p_id;
    end if;
  end if;
  return p_id;
end;
$$;

-- Return only the matching status of existing links in the caller's finance scope.
create function public.get_procurement_current_reviews(p_budget uuid,p_requests uuid[])
returns setof uuid language plpgsql stable security definer set search_path='' as $$
declare v_budget public.budget_lines;
begin
  if auth.uid() is null or not private.holds_any_role(array['finance_lead','governance']::public.app_role[]) then
    raise exception 'Finance scope required' using errcode='42501';
  end if;
  select * into v_budget from public.budget_lines b where b.id=p_budget
    and private.has_role(array['finance_lead','governance']::public.app_role[],b.cohort_id);
  if not found or coalesce(cardinality(p_requests),0) not between 1 and 26 then return; end if;
  return query
    select a.id from public.approval_requests a
    where a.id=v_budget.approval_request_id and a.id=any(p_requests)
      and private.procurement_review_matches(a,v_budget,null)
    union all
    select a.id from public.quotes q join public.approval_requests a on a.id=q.approval_request_id
    where q.budget_line_id=p_budget and a.id=any(p_requests)
      and private.procurement_review_matches(a,v_budget,q);
end;
$$;
revoke all on function public.get_procurement_current_reviews(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.get_procurement_current_reviews(uuid,uuid[]) to authenticated;
