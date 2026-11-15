-- Operations: notifications, public and cohort content, system settings,
-- operational approvals, budgets and procurement, imports, reporting and
-- integration sync state.

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------

create type public.notification_sensitivity as enum ('normal', 'confidential');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique check (char_length(event_key) between 1 and 200),
  category text not null check (category ~ '^[a-z][a-z0-9_.]*$'),
  title text not null check (char_length(title) between 1 and 200),
  neutral_preview text not null check (char_length(neutral_preview) between 1 and 300),
  body text check (char_length(body) <= 5000),
  sensitivity public.notification_sensitivity not null default 'normal',
  deep_link text check (deep_link ~ '^/'),
  is_required boolean not null default false,
  entity_table text,
  entity_id uuid,
  cohort_id uuid references public.cohorts (id),
  created_at timestamptz not null default now(),
  constraint notifications_confidential_body_check
    check (sensitivity <> 'confidential' or body is null)
);

comment on table public.notifications is
  'Created by the server only after a committed transition. event_key makes retries idempotent. Deep links are re-authorized on open.';

create trigger notifications_forbid_change
before update or delete on public.notifications
for each row execute function private.forbid_change();

create table public.notification_recipients (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications (id),
  user_id uuid not null references public.profiles (id),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notification_recipients_key unique (notification_id, user_id)
);

create index notification_recipients_inbox_idx
  on public.notification_recipients (user_id, created_at desc);
create index notification_recipients_unread_idx
  on public.notification_recipients (user_id)
  where read_at is null;

create type public.notification_channel as enum ('in_app', 'email');
create type public.notification_delivery_status as enum ('pending', 'sent', 'failed', 'cancelled');

create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.notification_recipients (id),
  channel public.notification_channel not null,
  status public.notification_delivery_status not null default 'pending',
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_deliveries_key unique (recipient_id, channel)
);

create trigger notification_deliveries_set_updated_at
before update on public.notification_deliveries
for each row execute function private.set_updated_at();

create table public.notification_preferences (
  user_id uuid not null references public.profiles (id),
  category text not null check (category ~ '^[a-z][a-z0-9_.]*$'),
  in_app_enabled boolean not null default true,
  email_enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, category)
);

create trigger notification_preferences_set_updated_at
before update on public.notification_preferences
for each row execute function private.set_updated_at();

create function private.guard_external_channel()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (tg_table_name = 'notification_deliveries' and new.channel <> 'in_app')
     or (tg_table_name = 'notification_preferences' and new.email_enabled) then
    perform private.assert_decision_resolved('D09');
  end if;
  return new;
end;
$$;

create trigger notification_deliveries_guard_channel
before insert or update on public.notification_deliveries
for each row execute function private.guard_external_channel();

create trigger notification_preferences_guard_channel
before insert or update on public.notification_preferences
for each row execute function private.guard_external_channel();

-- ---------------------------------------------------------------------------
-- Content
-- ---------------------------------------------------------------------------

create type public.content_kind as enum (
  'page', 'announcement', 'event', 'programme_summary', 'policy_summary', 'resource', 'showcase'
);
create type public.content_status as enum ('draft', 'review', 'published', 'withdrawn');
create type public.content_version_status as enum ('draft', 'review', 'published', 'superseded', 'withdrawn');

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9/-]{1,200}$'),
  kind public.content_kind not null,
  audience public.content_audience not null,
  cohort_id uuid references public.cohorts (id),
  owner_id uuid not null references public.profiles (id),
  status public.content_status not null default 'draft',
  first_published_at timestamptz,
  withdrawn_at timestamptz,
  withdrawn_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint content_items_cohort_check check ((audience = 'cohort') = (cohort_id is not null)),
  constraint content_items_withdrawn_check
    check ((status = 'withdrawn') = (withdrawn_at is not null and withdrawn_reason is not null))
);

comment on table public.content_items is
  'Every object has an explicit audience. Withdrawn items keep their slug so old URLs resolve to a withdrawn state.';

create trigger content_items_set_updated_at
before update on public.content_items
for each row execute function private.set_updated_at();

create trigger content_items_forbid_delete
before delete on public.content_items
for each row execute function private.forbid_delete();

create function private.guard_content_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.first_published_at is not null
     and (new.audience, new.cohort_id, new.slug) is distinct from (old.audience, old.cohort_id, old.slug) then
    raise exception 'Audience and URL are fixed after first publication; create a new item';
  end if;

  if private.is_api_write() and new.status is distinct from old.status and new.status in ('published', 'withdrawn') then
    raise exception 'Use publish_content_version or withdraw_content';
  end if;

  return new;
end;
$$;

create trigger content_items_guard
before update on public.content_items
for each row execute function private.guard_content_item();

create table public.content_versions (
  id uuid primary key default gen_random_uuid(),
  content_item_id uuid not null references public.content_items (id),
  version_number integer not null check (version_number > 0),
  status public.content_version_status not null default 'draft',
  title text not null check (char_length(title) between 1 and 300),
  body text,
  attachment_paths text[] not null default '{}',
  change_summary text,
  drafted_by uuid not null references public.profiles (id),
  published_by uuid references public.profiles (id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint content_versions_number_key unique (content_item_id, version_number),
  constraint content_versions_published_check
    check (status not in ('published', 'superseded') or (published_by is not null and published_at is not null))
);

create unique index content_versions_one_published_idx
  on public.content_versions (content_item_id)
  where status = 'published';

create trigger content_versions_set_updated_at
before update on public.content_versions
for each row execute function private.set_updated_at();

create trigger content_versions_forbid_delete
before delete on public.content_versions
for each row execute function private.forbid_delete();

create function private.guard_content_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('published', 'superseded', 'withdrawn') then
    if (to_jsonb(new) - array['status', 'updated_at']) is distinct from (to_jsonb(old) - array['status', 'updated_at'])
       or not (old.status = 'published' and new.status in ('superseded', 'withdrawn')) then
      raise exception 'Published content versions are immutable; draft a revision';
    end if;
  end if;

  if private.is_api_write() and new.status in ('published', 'superseded', 'withdrawn') and new.status <> old.status then
    raise exception 'Use publish_content_version or withdraw_content';
  end if;

  return new;
end;
$$;

create trigger content_versions_guard
before update on public.content_versions
for each row execute function private.guard_content_version();

create function private.can_publish_content(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.content_items c
    where c.id = p_item_id
      and (
        (c.audience = 'public' and private.has_role(array['community_publisher']::public.app_role[]))
        or (c.audience = 'cohort' and private.has_role(
              array['community_publisher', 'curriculum_lead']::public.app_role[], c.cohort_id))
        or (c.audience = 'internal' and private.has_role(
              array['community_publisher', 'governance']::public.app_role[]))
      )
  );
$$;

create function public.publish_content_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.content_versions;
  v_item public.content_items;
  v_actor uuid := (select auth.uid());
begin
  select * into v_version from public.content_versions where id = p_version_id for update;

  if v_version.id is null or v_version.status not in ('draft', 'review') then
    raise exception 'Content version % is not awaiting publication', p_version_id;
  end if;

  select * into v_item from public.content_items where id = v_version.content_item_id for update;

  if not private.can_publish_content(v_item.id) then
    raise exception 'Not authorized to publish to this audience' using errcode = '42501';
  end if;

  update public.content_versions set status = 'superseded'
  where content_item_id = v_item.id and status = 'published';

  update public.content_versions
  set status = 'published', published_by = v_actor, published_at = now()
  where id = p_version_id;

  update public.content_items
  set status = 'published',
      first_published_at = coalesce(first_published_at, now()),
      withdrawn_at = null,
      withdrawn_reason = null
  where id = v_item.id;

  perform private.record_audit(
    'content.published', 'content_versions', p_version_id, v_item.cohort_id, v_version.change_summary
  );
end;
$$;

create function public.withdraw_content(p_item_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.content_items;
begin
  select * into v_item from public.content_items where id = p_item_id for update;

  if v_item.id is null or v_item.status <> 'published' then
    raise exception 'Content % is not published', p_item_id;
  end if;

  if not private.can_publish_content(p_item_id) and v_item.owner_id <> (select auth.uid()) then
    raise exception 'Not authorized to withdraw this content' using errcode = '42501';
  end if;

  update public.content_versions set status = 'withdrawn'
  where content_item_id = p_item_id and status = 'published';

  update public.content_items
  set status = 'withdrawn', withdrawn_at = now(), withdrawn_reason = p_reason
  where id = p_item_id;

  perform private.record_audit('content.withdrawn', 'content_items', p_item_id, v_item.cohort_id, p_reason);
end;
$$;

grant execute on function public.publish_content_version(uuid) to authenticated;
grant execute on function public.withdraw_content(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- System settings
-- ---------------------------------------------------------------------------

create table public.system_settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_.]{2,100}$'),
  value jsonb not null,
  description text,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  constraint system_settings_no_secrets_check
    check (key !~* '(secret|password|token|private_key|service_role|api_key)')
);

comment on table public.system_settings is
  'Non-secret technical configuration only. Credentials live in the hosting provider''s secret store, never here or in exports.';

create table public.system_setting_revisions (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null references public.system_settings (key),
  previous_value jsonb,
  new_value jsonb not null,
  changed_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index system_setting_revisions_key_idx on public.system_setting_revisions (setting_key, created_at);

create trigger system_setting_revisions_forbid_change
before update or delete on public.system_setting_revisions
for each row execute function private.forbid_change();

create function private.record_setting_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then
    return new;
  end if;

  insert into public.system_setting_revisions (setting_key, previous_value, new_value, changed_by)
  values (new.key, case when tg_op = 'UPDATE' then old.value end, new.value, (select auth.uid()));
  return new;
end;
$$;

create trigger system_settings_record_revision
after insert or update on public.system_settings
for each row execute function private.record_setting_revision();

create trigger system_settings_forbid_delete
before delete on public.system_settings
for each row execute function private.forbid_delete();

-- ---------------------------------------------------------------------------
-- Operational approvals
-- ---------------------------------------------------------------------------

create type public.approval_kind as enum (
  'budget', 'quote', 'commitment', 'stock_exception', 'policy_exception', 'emergency_exception'
);
create type public.approval_status as enum ('submitted', 'approved', 'declined', 'changes_requested', 'withdrawn');
create type public.approval_decision_value as enum ('approved', 'declined', 'changes_requested');

create table public.approval_requests (
  id uuid primary key default gen_random_uuid(),
  kind public.approval_kind not null,
  title text not null check (char_length(title) between 1 and 300),
  summary text,
  subject_table text,
  subject_id uuid,
  cohort_id uuid references public.cohorts (id),
  approver_role public.app_role not null default 'governance',
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  request_version integer not null default 1 check (request_version > 0),
  status public.approval_status not null default 'submitted',
  requested_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.approval_requests is
  'Approval capability is separate from request creation. Editing the payload bumps request_version so stale decisions are rejected.';

create index approval_requests_queue_idx on public.approval_requests (status, approver_role, created_at);

create trigger approval_requests_set_updated_at
before update on public.approval_requests
for each row execute function private.set_updated_at();

create trigger approval_requests_forbid_delete
before delete on public.approval_requests
for each row execute function private.forbid_delete();

create function private.guard_approval_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.kind, new.requested_by, new.approver_role, new.cohort_id)
     is distinct from (old.kind, old.requested_by, old.approver_role, old.cohort_id) then
    raise exception 'Approval request routing cannot change';
  end if;

  if old.status in ('approved', 'declined', 'withdrawn') and to_jsonb(new) - 'updated_at' <> to_jsonb(old) - 'updated_at' then
    raise exception 'Decided approval requests are immutable';
  end if;

  if (new.payload, new.title, new.summary, new.subject_table, new.subject_id)
     is distinct from (old.payload, old.title, old.summary, old.subject_table, old.subject_id) then
    new.request_version := old.request_version + 1;
    new.status := 'submitted';
  end if;

  if private.is_api_write() and new.status not in ('submitted', 'withdrawn') and new.status <> old.status then
    raise exception 'Use decide_approval_request to decide';
  end if;

  return new;
end;
$$;

create trigger approval_requests_guard
before update on public.approval_requests
for each row execute function private.guard_approval_request();

create table public.approval_decisions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.approval_requests (id),
  request_version integer not null,
  decision public.approval_decision_value not null,
  reason text not null check (char_length(reason) between 1 and 5000),
  decided_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create index approval_decisions_request_idx on public.approval_decisions (request_id, created_at);

create trigger approval_decisions_forbid_change
before update or delete on public.approval_decisions
for each row execute function private.forbid_change();

create function public.decide_approval_request(
  p_request_id uuid,
  p_request_version integer,
  p_decision public.approval_decision_value,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.approval_requests;
  v_actor uuid;
  v_id uuid;
begin
  select * into v_request from public.approval_requests where id = p_request_id for update;

  if v_request.id is null or v_request.status <> 'submitted' then
    raise exception 'Approval request % is not awaiting a decision', p_request_id;
  end if;

  v_actor := private.require_role(array[v_request.approver_role], v_request.cohort_id);

  if v_actor = v_request.requested_by then
    raise exception 'Separation of duties: requesters must recuse from their own approval' using errcode = '42501';
  end if;

  if p_request_version <> v_request.request_version then
    raise exception 'Stale request: version % was reviewed but the current version is %',
      p_request_version, v_request.request_version;
  end if;

  insert into public.approval_decisions (request_id, request_version, decision, reason, decided_by)
  values (p_request_id, p_request_version, p_decision, p_reason, v_actor)
  returning id into v_id;

  update public.approval_requests set status = p_decision::text::public.approval_status where id = p_request_id;

  perform private.record_audit(
    'approval.' || p_decision::text, 'approval_requests', p_request_id, v_request.cohort_id, p_reason,
    null, jsonb_build_object('kind', v_request.kind, 'request_version', p_request_version)
  );

  return v_id;
end;
$$;

grant execute on function public.decide_approval_request(uuid, integer, public.approval_decision_value, text) to authenticated;

create function private.is_approved_request(p_request_id uuid, p_kind public.approval_kind)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.approval_requests r
    where r.id = p_request_id and r.kind = p_kind and r.status = 'approved'
  );
$$;

-- ---------------------------------------------------------------------------
-- Budgets and procurement
-- ---------------------------------------------------------------------------

create type public.budget_category as enum ('speakers', 'merchandise', 'events', 'operations', 'benefits', 'other');
create type public.budget_status as enum ('proposed', 'approved', 'closed');
create type public.quote_status as enum ('draft', 'submitted', 'approved', 'rejected');
create type public.expenditure_kind as enum ('commitment', 'actual');

create table public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid references public.cohorts (id),
  session_id uuid references public.sessions (id),
  category public.budget_category not null,
  description text not null check (char_length(description) between 1 and 1000),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  proposed_amount numeric(12, 2) not null check (proposed_amount >= 0),
  approved_amount numeric(12, 2) check (approved_amount >= 0),
  status public.budget_status not null default 'proposed',
  approval_request_id uuid references public.approval_requests (id),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budget_lines_approved_check
    check (status = 'proposed' or (approved_amount is not null and approval_request_id is not null))
);

comment on table public.budget_lines is
  'Proposed amounts are planning estimates; no booking or purchase is implied until approved and committed.';

create trigger budget_lines_set_updated_at
before update on public.budget_lines
for each row execute function private.set_updated_at();

create trigger budget_lines_forbid_delete
before delete on public.budget_lines
for each row execute function private.forbid_delete();

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  budget_line_id uuid not null references public.budget_lines (id),
  vendor text not null check (char_length(vendor) between 1 and 300),
  line_items jsonb not null default '[]'::jsonb check (jsonb_typeof(line_items) = 'array'),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  status public.quote_status not null default 'draft',
  approval_request_id uuid references public.approval_requests (id),
  submitted_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index quotes_budget_line_idx on public.quotes (budget_line_id);

create trigger quotes_set_updated_at
before update on public.quotes
for each row execute function private.set_updated_at();

create trigger quotes_forbid_delete
before delete on public.quotes
for each row execute function private.forbid_delete();

create table public.expenditures (
  id uuid primary key default gen_random_uuid(),
  budget_line_id uuid not null references public.budget_lines (id),
  quote_id uuid references public.quotes (id),
  kind public.expenditure_kind not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  invoice_reference text,
  approval_request_id uuid references public.approval_requests (id),
  recorded_by uuid not null references public.profiles (id),
  recorded_at timestamptz not null default now(),
  constraint expenditures_invoice_check check (kind <> 'actual' or invoice_reference is not null)
);

create index expenditures_budget_line_idx on public.expenditures (budget_line_id, kind);

comment on table public.expenditures is
  'Committed and actual spend stay separate rows. Commitments beyond the approved budget need an approved signoff.';

create trigger expenditures_forbid_change
before update or delete on public.expenditures
for each row execute function private.forbid_change();

create function private.guard_finance_approvals()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_line public.budget_lines;
  v_committed numeric;
begin
  if tg_table_name = 'budget_lines' then
    if new.status <> 'proposed' and (tg_op = 'INSERT' or old.status = 'proposed')
       and not private.is_approved_request(new.approval_request_id, 'budget') then
      raise exception 'Budget approval requires an approved budget request';
    end if;
  elsif tg_table_name = 'quotes' then
    if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved')
       and not private.is_approved_request(new.approval_request_id, 'quote') then
      raise exception 'A draft quote cannot become approved without a signoff';
    end if;
  elsif tg_table_name = 'expenditures' and new.kind = 'commitment' then
    select * into v_line from public.budget_lines where id = new.budget_line_id;

    if v_line.status <> 'approved' then
      raise exception 'Commitments need an approved budget line';
    end if;

    if new.currency <> v_line.currency then
      raise exception 'Commitment currency must match the budget line';
    end if;

    select coalesce(sum(amount), 0) into v_committed
    from public.expenditures where budget_line_id = new.budget_line_id and kind = 'commitment';

    if v_committed + new.amount > v_line.approved_amount
       and not private.is_approved_request(new.approval_request_id, 'commitment') then
      raise exception 'Over-budget commitments wait for the required signoff';
    end if;
  end if;

  return new;
end;
$$;

create trigger budget_lines_guard_approval
before insert or update on public.budget_lines
for each row execute function private.guard_finance_approvals();

create trigger quotes_guard_approval
before insert or update on public.quotes
for each row execute function private.guard_finance_approvals();

create trigger expenditures_guard_approval
before insert on public.expenditures
for each row execute function private.guard_finance_approvals();

-- ---------------------------------------------------------------------------
-- Imports
-- ---------------------------------------------------------------------------

create type public.import_type as enum (
  'cohort_days', 'phases', 'sessions', 'missions', 'inventory_plan', 'speakers', 'budget'
);
create type public.import_status as enum (
  'draft', 'validated', 'approved', 'running', 'completed', 'failed', 'partially_failed', 'cancelled'
);
create type public.import_row_action as enum ('create', 'update', 'skip', 'conflict');
create type public.import_row_status as enum ('pending', 'applied', 'failed', 'skipped');

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  import_type public.import_type not null,
  source_reference text not null check (char_length(source_reference) between 1 and 2048),
  source_checksum text,
  cohort_id uuid references public.cohorts (id),
  status public.import_status not null default 'draft',
  preview jsonb not null default '{}'::jsonb check (jsonb_typeof(preview) = 'object'),
  checkpoint jsonb not null default '{}'::jsonb check (jsonb_typeof(checkpoint) = 'object'),
  error_summary text,
  requested_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint import_jobs_approval_check
    check (status in ('draft', 'validated', 'cancelled') or (approved_by is not null and approved_at is not null)),
  constraint import_jobs_independent_check check (approved_by is null or approved_by <> requested_by)
);

comment on table public.import_jobs is
  'Planning imports create drafts only. They never create stock, awards or role grants. checkpoint makes partial runs resumable.';

create index import_jobs_status_idx on public.import_jobs (status, created_at);

create trigger import_jobs_set_updated_at
before update on public.import_jobs
for each row execute function private.set_updated_at();

create trigger import_jobs_forbid_delete
before delete on public.import_jobs
for each row execute function private.forbid_delete();

create table public.import_job_rows (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.import_jobs (id),
  row_number integer not null check (row_number > 0),
  source_key text,
  action public.import_row_action not null,
  status public.import_row_status not null default 'pending',
  target_table text,
  target_id uuid,
  payload jsonb not null default '{}'::jsonb,
  error text,
  constraint import_job_rows_key unique (job_id, row_number)
);

create index import_job_rows_status_idx on public.import_job_rows (job_id, status);

alter table public.cohort_days
  add constraint cohort_days_source_import_job_id_fkey
  foreign key (source_import_job_id) references public.import_jobs (id);

alter table public.inventory_plans
  add constraint inventory_plans_source_import_job_id_fkey
  foreign key (source_import_job_id) references public.import_jobs (id);

create function public.approve_import_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_actor uuid;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null or v_job.status <> 'validated' then
    raise exception 'Import job % must be validated before approval', p_job_id;
  end if;

  v_actor := private.require_role(array['governance', 'curriculum_lead']::public.app_role[], v_job.cohort_id);

  if v_actor = v_job.requested_by then
    raise exception 'Separation of duties: the requester cannot approve their own import' using errcode = '42501';
  end if;

  update public.import_jobs set status = 'approved', approved_by = v_actor, approved_at = now() where id = p_job_id;

  perform private.record_audit('import.approved', 'import_jobs', p_job_id, v_job.cohort_id);
end;
$$;

grant execute on function public.approve_import_job(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Reporting and integration state
-- ---------------------------------------------------------------------------

create table public.integration_sync_states (
  integration text primary key check (integration ~ '^[a-z][a-z0-9_]{1,40}$'),
  status public.sync_status not null default 'ok',
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now()
);

comment on table public.integration_sync_states is
  'Shown on dashboards as data freshness. Written by integration workers with the service role.';

create trigger integration_sync_states_set_updated_at
before update on public.integration_sync_states
for each row execute function private.set_updated_at();

create table public.report_exports (
  id uuid primary key default gen_random_uuid(),
  report_type text not null check (report_type ~ '^[a-z][a-z0-9_.]*$'),
  scope jsonb not null default '{}'::jsonb check (jsonb_typeof(scope) = 'object'),
  row_count integer check (row_count >= 0),
  requested_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

comment on table public.report_exports is
  'Log of role-scoped exports. Exports must apply the same scope as the screen and exclude confidential case text.';

create index report_exports_requested_by_idx on public.report_exports (requested_by, created_at);

create trigger report_exports_forbid_change
before update or delete on public.report_exports
for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.notifications enable row level security;
alter table public.notification_recipients enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.content_items enable row level security;
alter table public.content_versions enable row level security;
alter table public.system_settings enable row level security;
alter table public.system_setting_revisions enable row level security;
alter table public.approval_requests enable row level security;
alter table public.approval_decisions enable row level security;
alter table public.budget_lines enable row level security;
alter table public.quotes enable row level security;
alter table public.expenditures enable row level security;
alter table public.import_jobs enable row level security;
alter table public.import_job_rows enable row level security;
alter table public.integration_sync_states enable row level security;
alter table public.report_exports enable row level security;

grant select on public.content_items, public.content_versions to anon;

revoke update on public.notification_recipients from authenticated;
grant update (read_at) on public.notification_recipients to authenticated;

create policy "notifications: recipients read"
on public.notifications for select to authenticated
using (
  exists (
    select 1 from public.notification_recipients r
    where r.notification_id = notifications.id and r.user_id = (select auth.uid())
  )
);

create policy "notification recipients: users read own inbox"
on public.notification_recipients for select to authenticated
using (user_id = (select auth.uid()));

create policy "notification recipients: users mark own as read"
on public.notification_recipients for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "notification preferences: users manage own"
on public.notification_preferences for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "content items: public reads published public content"
on public.content_items for select to anon, authenticated
using (audience = 'public' and status in ('published', 'withdrawn'));

create policy "content items: members read cohort content"
on public.content_items for select to authenticated
using (audience = 'cohort' and status in ('published', 'withdrawn') and private.is_cohort_member(cohort_id));

create policy "content items: staff read internal content"
on public.content_items for select to authenticated
using (
  audience = 'internal' and status = 'published'
  and private.holds_any_role(enum_range(null::public.app_role))
);

create policy "content items: owners and publishers manage"
on public.content_items for all to authenticated
using (owner_id = (select auth.uid()) or private.can_publish_content(id))
with check (
  owner_id = (select auth.uid())
  and private.holds_any_role(array['community_publisher', 'curriculum_lead', 'governance', 'event_operations']::public.app_role[])
);

create policy "content versions: readers of published versions"
on public.content_versions for select to anon, authenticated
using (
  status = 'published'
  and exists (select 1 from public.content_items c where c.id = content_item_id)
);

create policy "content versions: owners and publishers manage"
on public.content_versions for all to authenticated
using (
  exists (
    select 1 from public.content_items c
    where c.id = content_item_id
      and (c.owner_id = (select auth.uid()) or private.can_publish_content(c.id))
  )
)
with check (
  drafted_by = (select auth.uid())
  and exists (
    select 1 from public.content_items c
    where c.id = content_item_id
      and (c.owner_id = (select auth.uid()) or private.can_publish_content(c.id))
  )
);

create policy "system settings: platform admins manage"
on public.system_settings for all to authenticated
using (private.has_role(array['platform_admin']::public.app_role[]))
with check (private.has_role(array['platform_admin']::public.app_role[]) and updated_by = (select auth.uid()));

create policy "system setting revisions: platform admins read"
on public.system_setting_revisions for select to authenticated
using (private.has_role(array['platform_admin']::public.app_role[]));

create policy "approval requests: requesters manage own"
on public.approval_requests for all to authenticated
using (requested_by = (select auth.uid()))
with check (
  requested_by = (select auth.uid())
  and private.holds_any_role(enum_range(null::public.app_role))
);

create policy "approval requests: approvers read scoped"
on public.approval_requests for select to authenticated
using (private.has_role(array[approver_role, 'governance'::public.app_role], cohort_id));

create policy "approval decisions: readers of the request"
on public.approval_decisions for select to authenticated
using (exists (select 1 from public.approval_requests r where r.id = request_id));

create policy "budget lines: finance and governance manage"
on public.budget_lines for all to authenticated
using (private.has_role(array['finance_lead', 'governance']::public.app_role[], cohort_id))
with check (private.has_role(array['finance_lead', 'governance']::public.app_role[], cohort_id));

create policy "budget lines: event operations read session budgets"
on public.budget_lines for select to authenticated
using (session_id is not null and private.has_role(array['event_operations']::public.app_role[], cohort_id));

create policy "quotes: finance and governance manage"
on public.quotes for all to authenticated
using (
  exists (
    select 1 from public.budget_lines b
    where b.id = budget_line_id
      and private.has_role(array['finance_lead', 'governance']::public.app_role[], b.cohort_id)
  )
)
with check (
  submitted_by = (select auth.uid())
  and exists (
    select 1 from public.budget_lines b
    where b.id = budget_line_id
      and private.has_role(array['finance_lead', 'governance']::public.app_role[], b.cohort_id)
  )
);

create policy "expenditures: finance reads"
on public.expenditures for select to authenticated
using (
  exists (
    select 1 from public.budget_lines b
    where b.id = budget_line_id
      and private.has_role(array['finance_lead', 'governance']::public.app_role[], b.cohort_id)
  )
);

create policy "expenditures: finance records"
on public.expenditures for insert to authenticated
with check (
  recorded_by = (select auth.uid())
  and exists (
    select 1 from public.budget_lines b
    where b.id = budget_line_id
      and private.has_role(array['finance_lead']::public.app_role[], b.cohort_id)
  )
);

create policy "import jobs: importers read and draft"
on public.import_jobs for select to authenticated
using (private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], cohort_id));

create policy "import jobs: importers create drafts"
on public.import_jobs for insert to authenticated
with check (
  requested_by = (select auth.uid())
  and status = 'draft'
  and private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], cohort_id)
);

create policy "import job rows: readers of the job"
on public.import_job_rows for select to authenticated
using (exists (select 1 from public.import_jobs j where j.id = job_id));

create policy "integration sync states: staff read"
on public.integration_sync_states for select to authenticated
using (private.holds_any_role(enum_range(null::public.app_role)));

create policy "report exports: users read own export log"
on public.report_exports for select to authenticated
using (requested_by = (select auth.uid()));

create policy "report exports: governance reads export log"
on public.report_exports for select to authenticated
using (private.has_role(array['governance']::public.app_role[]));

create policy "report exports: staff log own exports"
on public.report_exports for insert to authenticated
with check (
  requested_by = (select auth.uid())
  and private.holds_any_role(enum_range(null::public.app_role))
);

grant execute on all functions in schema private to authenticated, service_role;
