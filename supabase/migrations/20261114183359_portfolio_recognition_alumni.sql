-- Portfolios with item-level consent and publisher approval, recognition
-- periods computed from verified XP, and alumni memberships.

grant usage on schema private to anon;

-- ---------------------------------------------------------------------------
-- Portfolios
-- ---------------------------------------------------------------------------

create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id),
  public_slug text unique check (public_slug ~ '^[a-z0-9][a-z0-9-]{2,62}$'),
  public_display_name text check (char_length(public_display_name) between 1 and 100),
  headline text check (char_length(headline) <= 200),
  summary text check (char_length(summary) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.portfolios is
  'Optional. Public fields are written by the member; wallet, contact, rubric and support data never appear here.';

create trigger portfolios_set_updated_at
before update on public.portfolios
for each row execute function private.set_updated_at();

create type public.portfolio_source_type as enum (
  'learning_submission', 'contribution_award', 'project', 'assessment'
);

create table public.portfolio_items (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.portfolios (id),
  source_type public.portfolio_source_type not null,
  learning_submission_id uuid references public.learning_submissions (id),
  contribution_award_id uuid references public.contribution_awards (id),
  project_id uuid references public.projects (id),
  assessment_submission_id uuid references public.assessment_submissions (id),
  public_title text not null check (char_length(public_title) between 1 and 200),
  public_summary text check (char_length(public_summary) <= 5000),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portfolio_items_source_check check (
    num_nonnulls(learning_submission_id, contribution_award_id, project_id, assessment_submission_id) = 1
    and case source_type
      when 'learning_submission' then learning_submission_id is not null
      when 'contribution_award' then contribution_award_id is not null
      when 'project' then project_id is not null
      when 'assessment' then assessment_submission_id is not null
    end
  )
);

comment on table public.portfolio_items is
  'References accepted evidence instead of copying it. Private repository links and reviewer notes are never copied into public fields.';

create index portfolio_items_portfolio_idx on public.portfolio_items (portfolio_id, sort_order);

create trigger portfolio_items_set_updated_at
before update on public.portfolio_items
for each row execute function private.set_updated_at();

create function private.guard_portfolio_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from public.portfolios where id = new.portfolio_id;

  if tg_op = 'UPDATE' and (new.portfolio_id, new.source_type, new.learning_submission_id, new.contribution_award_id,
                          new.project_id, new.assessment_submission_id)
     is distinct from (old.portfolio_id, old.source_type, old.learning_submission_id, old.contribution_award_id,
                       old.project_id, old.assessment_submission_id) then
    raise exception 'Portfolio item sources cannot change; add a new item';
  end if;

  if not (
    (new.learning_submission_id is not null and exists (
      select 1 from public.learning_submissions s
      join public.cohort_memberships m on m.id = s.membership_id
      where s.id = new.learning_submission_id and s.status = 'accepted' and m.user_id = v_owner))
    or (new.contribution_award_id is not null and exists (
      select 1 from public.contribution_award_shares sh
      where sh.award_id = new.contribution_award_id and sh.user_id = v_owner))
    or (new.project_id is not null and private.is_project_member(new.project_id, v_owner))
    or (new.assessment_submission_id is not null and exists (
      select 1 from public.assessment_submissions s
      join public.cohort_memberships m on m.id = s.membership_id
      where s.id = new.assessment_submission_id and s.status = 'evaluated' and m.user_id = v_owner))
  ) then
    raise exception 'Portfolio items must reference your own accepted or verified work';
  end if;

  return new;
end;
$$;

create trigger portfolio_items_guard
before insert or update on public.portfolio_items
for each row execute function private.guard_portfolio_item();

create type public.publication_status as enum (
  'pending_approval', 'published', 'rejected', 'withdrawn', 'removed'
);

create table public.portfolio_publications (
  id uuid primary key default gen_random_uuid(),
  portfolio_item_id uuid not null references public.portfolio_items (id),
  status public.publication_status not null default 'pending_approval',
  consented_at timestamptz not null default now(),
  consent_policy_version_id uuid not null references public.policy_versions (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  published_at timestamptz,
  ended_at timestamptz,
  ended_by uuid references public.profiles (id),
  end_reason text,
  created_at timestamptz not null default now(),
  constraint portfolio_publications_published_check
    check (status <> 'published' or (approved_by is not null and approved_at is not null and published_at is not null)),
  constraint portfolio_publications_ended_check
    check ((status in ('rejected', 'withdrawn', 'removed')) = (ended_at is not null and ended_by is not null))
);

comment on table public.portfolio_publications is
  'Item-level consent plus publisher approval. Withdrawal ends the publication without erasing private history.';

create unique index portfolio_publications_active_idx
  on public.portfolio_publications (portfolio_item_id)
  where status in ('pending_approval', 'published');

create trigger portfolio_publications_forbid_delete
before delete on public.portfolio_publications
for each row execute function private.forbid_delete();

create function private.guard_portfolio_publication()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.assert_decision_resolved('D07');

    if new.status <> 'pending_approval' then
      raise exception 'Publications start pending approval';
    end if;

    if not exists (
      select 1 from public.policy_versions pv
      join public.policies p on p.id = pv.policy_id
      where pv.id = new.consent_policy_version_id and p.key = 'consent' and pv.status = 'approved'
    ) then
      raise exception 'Consent must reference the current approved consent policy';
    end if;
    return new;
  end if;

  if old.status in ('rejected', 'withdrawn', 'removed')
     or (new.portfolio_item_id, new.consented_at, new.consent_policy_version_id)
        is distinct from (old.portfolio_item_id, old.consented_at, old.consent_policy_version_id) then
    raise exception 'Ended publications are history; request a new publication';
  end if;

  if private.is_api_write() then
    raise exception 'Use approve_portfolio_publication or end_portfolio_publication';
  end if;

  return new;
end;
$$;

create trigger portfolio_publications_guard
before insert or update on public.portfolio_publications
for each row execute function private.guard_portfolio_publication();

create function private.portfolio_item_owner(p_item_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id
  from public.portfolio_items i
  join public.portfolios p on p.id = i.portfolio_id
  where i.id = p_item_id;
$$;

create function private.is_item_published(p_item_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.portfolio_publications pp
    where pp.portfolio_item_id = p_item_id and pp.status = 'published'
  );
$$;

create function private.has_published_items(p_portfolio_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.portfolio_items i
    join public.portfolio_publications pp on pp.portfolio_item_id = i.id and pp.status = 'published'
    where i.portfolio_id = p_portfolio_id
  );
$$;

grant execute on function private.is_item_published(uuid) to anon;
grant execute on function private.has_published_items(uuid) to anon;

create function public.approve_portfolio_publication(p_publication_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['community_publisher']::public.app_role[]);
  v_publication public.portfolio_publications;
begin
  select * into v_publication from public.portfolio_publications where id = p_publication_id for update;

  if v_publication.id is null or v_publication.status <> 'pending_approval' then
    raise exception 'Publication % is not awaiting approval', p_publication_id;
  end if;

  if private.portfolio_item_owner(v_publication.portfolio_item_id) = v_actor then
    raise exception 'Separation of duties: publishers cannot approve their own showcase' using errcode = '42501';
  end if;

  perform private.assert_decision_resolved('D07');

  if p_approve then
    update public.portfolio_publications
    set status = 'published', approved_by = v_actor, approved_at = now(), published_at = now()
    where id = p_publication_id;
  else
    update public.portfolio_publications
    set status = 'rejected', ended_at = now(), ended_by = v_actor, end_reason = p_reason
    where id = p_publication_id;
  end if;

  perform private.record_audit(
    case when p_approve then 'portfolio.publication.approved' else 'portfolio.publication.rejected' end,
    'portfolio_publications', p_publication_id, null, p_reason
  );
end;
$$;

-- The owner withdraws consent; a publisher removes content. Either ends the
-- public record immediately.
create function public.end_portfolio_publication(p_publication_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_publication public.portfolio_publications;
  v_is_owner boolean;
begin
  select * into v_publication from public.portfolio_publications where id = p_publication_id for update;

  if v_publication.id is null or v_publication.status not in ('pending_approval', 'published') then
    raise exception 'Publication % is not active', p_publication_id;
  end if;

  v_is_owner := private.portfolio_item_owner(v_publication.portfolio_item_id) = v_actor;

  if not v_is_owner and not private.has_role(array['community_publisher']::public.app_role[]) then
    raise exception 'Not authorized to end this publication' using errcode = '42501';
  end if;

  update public.portfolio_publications
  set status = case when v_is_owner then 'withdrawn' else 'removed' end::public.publication_status,
      ended_at = now(), ended_by = v_actor, end_reason = p_reason
  where id = p_publication_id;

  perform private.record_audit(
    case when v_is_owner then 'portfolio.consent.withdrawn' else 'portfolio.publication.removed' end,
    'portfolio_publications', p_publication_id, null, p_reason
  );
end;
$$;

grant execute on function public.approve_portfolio_publication(uuid, boolean, text) to authenticated;
grant execute on function public.end_portfolio_publication(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Recognition
-- ---------------------------------------------------------------------------

create table public.recognition_preferences (
  user_id uuid primary key references public.profiles (id),
  public_identity_consent boolean not null default false,
  consent_policy_version_id uuid references public.policy_versions (id),
  consented_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint recognition_preferences_consent_check
    check (not public_identity_consent or (consent_policy_version_id is not null and consented_at is not null))
);

create trigger recognition_preferences_set_updated_at
before update on public.recognition_preferences
for each row execute function private.set_updated_at();

create function private.guard_recognition_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.public_identity_consent and (tg_op = 'INSERT' or not old.public_identity_consent) then
    perform private.assert_decision_resolved('D07');
    new.consented_at := now();
  end if;
  return new;
end;
$$;

create trigger recognition_preferences_guard
before insert or update on public.recognition_preferences
for each row execute function private.guard_recognition_consent();

create type public.recognition_audience as enum ('cohort', 'newcomers', 'alumni', 'public');
create type public.recognition_period_status as enum ('draft', 'approved', 'published', 'withdrawn');

create table public.recognition_periods (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid references public.cohorts (id),
  name text not null check (char_length(name) between 1 and 200),
  audience public.recognition_audience not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.recognition_period_status not null default 'draft',
  policy_version_id uuid references public.policy_versions (id),
  drafted_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  published_by uuid references public.profiles (id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recognition_periods_range_check check (ends_at > starts_at),
  constraint recognition_periods_approval_check
    check (status in ('draft', 'withdrawn') or approved_by is not null),
  constraint recognition_periods_independent_check
    check (approved_by is null or approved_by <> drafted_by),
  constraint recognition_periods_published_check
    check (status <> 'published' or (published_by is not null and published_at is not null))
);

create trigger recognition_periods_set_updated_at
before update on public.recognition_periods
for each row execute function private.set_updated_at();

-- Ranks use verified contribution XP net of reversals; VC spending, stars,
-- followers and attendance never affect them. Identities appear only with consent.
create function public.recognition_leaderboard(p_period_id uuid)
returns table (rank bigint, display_name text, xp bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with period as (
    select * from public.recognition_periods
    where id = p_period_id
      and status = 'published'
      and (audience = 'public' or (select auth.uid()) is not null)
  ),
  ledger as (
    select t.wallet_id, t.amount, coalesce(t.award_id, original.award_id) as award_id
    from public.xp_transactions t
    left join public.xp_transactions original on original.id = t.reverses_transaction_id
  ),
  totals as (
    select w.user_id, sum(l.amount) as xp
    from ledger l
    join public.contribution_awards a on a.id = l.award_id
    join public.contribution_claims c on c.id = a.claim_id
    join public.wallets w on w.id = l.wallet_id
    cross join period p
    where a.issued_at >= p.starts_at
      and a.issued_at < p.ends_at
      and (p.cohort_id is null or c.cohort_id = p.cohort_id)
      and (
        p.audience in ('cohort', 'public')
        or (p.audience = 'alumni' and exists (
          select 1 from public.cohort_memberships m where m.user_id = w.user_id and m.status = 'graduated'))
        or (p.audience = 'newcomers' and exists (
          select 1 from public.cohort_memberships m
          where m.user_id = w.user_id and m.status = 'active'
            and (p.cohort_id is null or m.cohort_id = p.cohort_id)))
      )
    group by w.user_id
    having sum(l.amount) > 0
  )
  select
    rank() over (order by t.xp desc),
    case when rp.public_identity_consent then coalesce(pf.display_name, pf.full_name) end,
    t.xp
  from totals t
  join public.profiles pf on pf.id = t.user_id
  left join public.recognition_preferences rp on rp.user_id = t.user_id
  order by 1;
$$;

grant execute on function public.recognition_leaderboard(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Alumni
-- ---------------------------------------------------------------------------

create type public.alumni_status as enum ('active', 'inactive');

create table public.alumni_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  membership_id uuid not null unique references public.cohort_memberships (id),
  terms_policy_version_id uuid not null references public.policy_versions (id),
  status public.alumni_status not null default 'active',
  directory_opt_in boolean not null default false,
  joined_at timestamptz not null default now(),
  ended_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint alumni_memberships_end_check check ((status = 'inactive') = (ended_at is not null))
);

comment on table public.alumni_memberships is
  'Created on graduation under the approved graduate terms (decision D12). Never grants mentor or staff roles.';

create trigger alumni_memberships_set_updated_at
before update on public.alumni_memberships
for each row execute function private.set_updated_at();

create trigger alumni_memberships_forbid_delete
before delete on public.alumni_memberships
for each row execute function private.forbid_delete();

create function private.create_alumni_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.alumni_memberships (user_id, membership_id, terms_policy_version_id)
  select m.user_id, m.id, new.policy_version_id
  from public.cohort_memberships m
  where m.id = new.membership_id;
  return new;
end;
$$;

create trigger graduation_records_create_alumni
after insert on public.graduation_records
for each row execute function private.create_alumni_membership();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.portfolios enable row level security;
alter table public.portfolio_items enable row level security;
alter table public.portfolio_publications enable row level security;
alter table public.recognition_preferences enable row level security;
alter table public.recognition_periods enable row level security;
alter table public.alumni_memberships enable row level security;

grant select (id, public_slug, public_display_name, headline, summary) on public.portfolios to anon;
grant select (id, portfolio_id, source_type, public_title, public_summary, sort_order) on public.portfolio_items to anon;

revoke update on public.alumni_memberships from authenticated;
grant update (directory_opt_in) on public.alumni_memberships to authenticated;

create policy "portfolios: owners manage own"
on public.portfolios for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "portfolios: anyone reads portfolios with published items"
on public.portfolios for select to anon, authenticated
using (private.has_published_items(id));

create policy "portfolios: publishers read for review"
on public.portfolios for select to authenticated
using (private.has_role(array['community_publisher']::public.app_role[]));

create policy "portfolio items: owners manage own"
on public.portfolio_items for all to authenticated
using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = (select auth.uid())))
with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = (select auth.uid())));

create policy "portfolio items: anyone reads published items"
on public.portfolio_items for select to anon, authenticated
using (private.is_item_published(id));

create policy "portfolio items: publishers read for review"
on public.portfolio_items for select to authenticated
using (private.has_role(array['community_publisher']::public.app_role[]));

create policy "publications: owners read and request"
on public.portfolio_publications for select to authenticated
using (private.portfolio_item_owner(portfolio_item_id) = (select auth.uid()));

create policy "publications: owners give consent"
on public.portfolio_publications for insert to authenticated
with check (private.portfolio_item_owner(portfolio_item_id) = (select auth.uid()));

create policy "publications: publishers read"
on public.portfolio_publications for select to authenticated
using (private.has_role(array['community_publisher']::public.app_role[]));

create policy "recognition preferences: owners manage own"
on public.recognition_preferences for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "recognition periods: members read published"
on public.recognition_periods for select to authenticated
using (status = 'published');

create policy "recognition periods: publishers manage"
on public.recognition_periods for all to authenticated
using (private.has_role(array['community_publisher', 'governance']::public.app_role[], cohort_id))
with check (private.has_role(array['community_publisher', 'governance']::public.app_role[], cohort_id));

create policy "alumni: own record"
on public.alumni_memberships for select to authenticated
using (user_id = (select auth.uid()));

create policy "alumni: update own directory preference"
on public.alumni_memberships for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create function private.is_active_alumnus()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.alumni_memberships a
    where a.user_id = (select auth.uid()) and a.status = 'active'
  );
$$;

create policy "alumni: opted-in alumni see each other"
on public.alumni_memberships for select to authenticated
using (directory_opt_in and private.is_active_alumnus());

create policy "alumni: governance reads"
on public.alumni_memberships for select to authenticated
using (private.holds_any_role(array['governance']::public.app_role[]));

grant execute on all functions in schema private to authenticated, service_role;
