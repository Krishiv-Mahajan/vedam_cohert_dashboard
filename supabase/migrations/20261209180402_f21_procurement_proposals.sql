-- PR7. F38 owns decisions. Finance source records bind the decision to exact terms.
create function private.guard_procurement_api_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  if private.is_api_write() then
    raise exception 'Use procurement commands' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger budget_lines_command_only before insert or update on public.budget_lines
  for each row execute function private.guard_procurement_api_write();
create trigger quotes_command_only before insert or update on public.quotes
  for each row execute function private.guard_procurement_api_write();

alter table public.budget_lines add column proposal_revision integer check (proposal_revision > 0);
alter table public.quotes add column proposal_revision integer check (proposal_revision > 0);

create table private.procurement_review_snapshots (
  request_id uuid not null references public.approval_requests(id),
  request_version integer not null,
  payload jsonb not null,
  primary key (request_id, request_version)
);
alter table private.procurement_review_snapshots enable row level security;
revoke all on private.procurement_review_snapshots from public, anon, authenticated;
create trigger procurement_review_snapshots_immutable
  before update or delete on private.procurement_review_snapshots
  for each row execute function private.forbid_change();

create function private.procurement_intent(p_budget public.budget_lines, p_quote public.quotes)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'budget_id', (p_budget).id,
    'cohort_id', (p_budget).cohort_id,
    'session_id', (p_budget).session_id,
    'description', (p_budget).description,
    'category', (p_budget).category,
    'currency', (p_budget).currency,
    'budget_amount', (p_budget).proposed_amount,
    'budget_revision', (p_budget).proposal_revision,
    'amount', coalesce((p_quote).total_amount, (p_budget).proposed_amount),
    'revision', coalesce((p_quote).proposal_revision, (p_budget).proposal_revision)
  ) || case when (p_quote).id is null then '{}'::jsonb else jsonb_build_object(
    'quote_id', (p_quote).id, 'vendor', (p_quote).vendor, 'line_items', (p_quote).line_items,
    'over_proposed_budget', (p_quote).total_amount > (p_budget).proposed_amount
  ) end
$$;

create function private.procurement_money(p_input jsonb)
returns numeric language plpgsql immutable set search_path = '' as $$
declare v_text text := p_input #>> '{}';
begin
  if jsonb_typeof(p_input) is distinct from 'string'
    or v_text !~ '^[0-9]{1,10}([.][0-9]{1,2})?$' then
    raise exception 'Invalid money amount' using errcode = '22023';
  end if;
  return v_text::numeric;
end;
$$;

create function public.save_procurement_proposal(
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
  end if;

  if p_action = 'apply' then
    if v_revision is null or v_request.status is distinct from 'approved'
      or v_request.payload is distinct from private.procurement_intent(v_budget, v_quote)
      or not exists (
        select 1 from private.procurement_review_snapshots
        where request_id = v_request_id and request_version = v_request.request_version
          and payload = v_request.payload
      )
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
    or (p_kind = 'quote' and v_quote.status = 'approved')
    or (v_request_id is not null and (p_action <> 'submit' or v_request.status <> 'changes_requested')) then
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
    if v_request_id is null then
      v_request_id := public.submit_approval_request(v_kind, left(v_title,200), null, v_cohort, v_intent, v_table, p_id);
    else
      perform public.revise_approval_request(v_request_id, left(v_title,200), null, v_intent, 'Updated procurement proposal');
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

revoke all on function private.procurement_intent(public.budget_lines,public.quotes),
  private.procurement_money(jsonb), private.guard_procurement_api_write()
  from public, anon, authenticated;
revoke all on function public.save_procurement_proposal(text,uuid,uuid,integer,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.save_procurement_proposal(text,uuid,uuid,integer,text,jsonb)
  to authenticated;
