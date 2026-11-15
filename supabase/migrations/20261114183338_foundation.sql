-- Foundation: helper schema, deny-by-default privileges, profiles, scoped role
-- grants, conflict declarations, versioned policies, the launch decision
-- register (D01-D12) and the append-only audit trail.

create extension if not exists btree_gist with schema extensions;
create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

-- Helper functions used by RLS policies live in a schema that the Data API
-- does not expose.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Deny by default. Anonymous visitors get no table access unless a table is
-- explicitly published. TRUNCATE bypasses RLS, so API roles never get it.
-- Functions are not executable by API roles unless explicitly granted. The
-- PUBLIC execute grant is a global default, so it must be revoked globally;
-- a schema-scoped revoke cannot remove it.
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from authenticated;
alter default privileges for role postgres
  revoke execute on functions from public;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Shared trigger helpers
-- ---------------------------------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function private.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% on public.% is not allowed: records are append-only',
    tg_op, tg_table_name
    using errcode = 'P0001',
      hint = 'Append a linked correction instead of editing or deleting history.';
end;
$$;

create function private.forbid_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'DELETE on public.% is not allowed: history is preserved',
    tg_table_name
    using errcode = 'P0001';
end;
$$;

-- True for writes made directly through the Data API. Inside security definer
-- command functions current_user is the function owner instead, so triggers
-- use this to restrict direct writes to self-service transitions. Only call it
-- from SECURITY INVOKER triggers: a definer trigger always sees its owner.
create function private.is_api_write()
returns boolean
language sql
stable
set search_path = ''
as $$
  select current_user in ('anon', 'authenticated');
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 200),
  display_name text check (char_length(display_name) between 1 and 80),
  avatar_url text check (char_length(avatar_url) <= 2048),
  bio text check (char_length(bio) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per auth user. Holds display information only; verified identity lives in institutional_identities and github_accounts.';

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

-- Contact details are separated so cohort-wide profile reads never expose them.
create table public.profile_contact_details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone text check (char_length(phone) <= 32),
  personal_email extensions.citext check (char_length(personal_email) <= 320),
  share_with_pod boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profile_contact_details_set_updated_at
before update on public.profile_contact_details
for each row execute function private.set_updated_at();

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

alter table public.profiles enable row level security;
alter table public.profile_contact_details enable row level security;

revoke update on public.profiles from authenticated;
grant update (full_name, display_name, avatar_url, bio) on public.profiles to authenticated;

create policy "profiles: users read own profile"
on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy "profiles: users update own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "profile contact details: users read own"
on public.profile_contact_details for select to authenticated
using (user_id = (select auth.uid()));

create policy "profile contact details: users insert own"
on public.profile_contact_details for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "profile contact details: users update own"
on public.profile_contact_details for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Scoped role grants
-- ---------------------------------------------------------------------------

-- Staff roles from the Feature Book role matrix. Public visitor, applicant and
-- student access is derived from applications and memberships, not grants.
create type public.app_role as enum (
  'mentor',              -- MEN
  'track_lead',          -- TRL
  'curriculum_lead',     -- CUR
  'technical_lead',      -- TEC
  'scorer',              -- SCR
  'verification_lead',   -- VER
  'appeals_panel',       -- APL
  'event_operations',    -- OPS
  'rewards_custodian',   -- INV
  'finance_lead',        -- FIN
  'community_publisher', -- COM
  'governance',          -- GOV
  'platform_admin',      -- SYS
  'integration_worker'   -- SVC
);

create type public.grant_scope_type as enum (
  'global', 'cohort', 'track', 'cohort_track', 'pod', 'repository', 'project'
);

create type public.role_grant_status as enum (
  'pending_approval', 'active', 'rejected', 'revoked'
);

create table public.role_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  role public.app_role not null,
  scope_type public.grant_scope_type not null,
  scope_id uuid,
  is_senior boolean not null default false,
  status public.role_grant_status not null default 'pending_approval',
  reason text not null check (char_length(reason) between 1 and 1000),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  requested_by uuid not null references public.profiles (id),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_reason text,
  revoked_by uuid references public.profiles (id),
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint role_grants_scope_check
    check ((scope_type = 'global') = (scope_id is null)),
  constraint role_grants_validity_check
    check (valid_until is null or valid_until > valid_from),
  constraint role_grants_senior_check
    check (not is_senior or role = 'scorer'),
  constraint role_grants_decision_check
    check ((status = 'pending_approval') = (decided_by is null and decided_at is null)),
  constraint role_grants_independent_decision_check
    check (decided_by is null or (decided_by <> user_id and decided_by <> requested_by)),
  constraint role_grants_revocation_check
    check ((status = 'revoked') = (revoked_by is not null and revoked_at is not null and revoke_reason is not null)),
  constraint role_grants_no_overlap
    exclude using gist (
      user_id with =,
      role with =,
      scope_type with =,
      coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid) with =,
      tstzrange(valid_from, valid_until) with &&
    ) where (status in ('pending_approval', 'active'))
);

comment on table public.role_grants is
  'Capability = role + record scope. A grant is active only after independent approval and only inside its validity window. Platform admins receive no implicit scoring, wallet or welfare authority.';

create index role_grants_user_active_idx
  on public.role_grants (user_id, role)
  where status = 'active';
create index role_grants_scope_idx on public.role_grants (scope_type, scope_id);

create trigger role_grants_set_updated_at
before update on public.role_grants
for each row execute function private.set_updated_at();

create trigger role_grants_forbid_delete
before delete on public.role_grants
for each row execute function private.forbid_delete();

-- Scope targets live in later domain migrations, so existence is validated by
-- table name instead of a foreign key.
create function private.validate_grant_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_table text;
  v_exists boolean;
begin
  if new.scope_type = 'global' then
    return new;
  end if;

  v_table := case new.scope_type
    when 'cohort' then 'cohorts'
    when 'track' then 'tracks'
    when 'cohort_track' then 'cohort_tracks'
    when 'pod' then 'pods'
    when 'repository' then 'repositories'
    when 'project' then 'projects'
  end;

  if to_regclass('public.' || v_table) is null then
    raise exception 'Scope type % is not available yet', new.scope_type;
  end if;

  execute format('select exists (select 1 from public.%I where id = $1)', v_table)
    into v_exists
    using new.scope_id;

  if not v_exists then
    raise exception 'Grant scope % % does not exist', new.scope_type, new.scope_id
      using errcode = '23503';
  end if;

  return new;
end;
$$;

create trigger role_grants_validate_scope
before insert or update of scope_type, scope_id on public.role_grants
for each row execute function private.validate_grant_scope();

-- Grants are decided once; only the status lifecycle may change afterwards.
create function private.guard_role_grant_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.user_id, new.role, new.scope_type, new.scope_id, new.is_senior,
      new.reason, new.valid_from, new.valid_until, new.requested_by)
     is distinct from
     (old.user_id, old.role, old.scope_type, old.scope_id, old.is_senior,
      old.reason, old.valid_from, old.valid_until, old.requested_by) then
    raise exception 'Role grant terms are immutable; revoke and request a new grant';
  end if;

  if not (
    (old.status = 'pending_approval' and new.status in ('active', 'rejected'))
    or (old.status = 'active' and new.status = 'revoked')
    or old.status = new.status
  ) then
    raise exception 'Invalid role grant transition % -> %', old.status, new.status;
  end if;

  return new;
end;
$$;

create trigger role_grants_guard_update
before update on public.role_grants
for each row execute function private.guard_role_grant_update();

create function private.user_has_role(
  p_user_id uuid,
  p_roles public.app_role[],
  p_cohort_id uuid default null,
  p_track_id uuid default null,
  p_cohort_track_id uuid default null,
  p_pod_id uuid default null,
  p_repository_id uuid default null,
  p_project_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.role_grants g
    where g.user_id = p_user_id
      and g.role = any (p_roles)
      and g.status = 'active'
      and g.valid_from <= now()
      and (g.valid_until is null or g.valid_until > now())
      and (
        g.scope_type = 'global'
        or (g.scope_type = 'cohort' and g.scope_id = p_cohort_id)
        or (g.scope_type = 'track' and g.scope_id = p_track_id)
        or (g.scope_type = 'cohort_track' and g.scope_id = p_cohort_track_id)
        or (g.scope_type = 'pod' and g.scope_id = p_pod_id)
        or (g.scope_type = 'repository' and g.scope_id = p_repository_id)
        or (g.scope_type = 'project' and g.scope_id = p_project_id)
      )
  );
$$;

create function private.has_role(
  p_roles public.app_role[],
  p_cohort_id uuid default null,
  p_track_id uuid default null,
  p_cohort_track_id uuid default null,
  p_pod_id uuid default null,
  p_repository_id uuid default null,
  p_project_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.user_has_role(
    (select auth.uid()), p_roles, p_cohort_id, p_track_id, p_cohort_track_id,
    p_pod_id, p_repository_id, p_project_id
  );
$$;

-- True when the current user holds any of the roles in any scope.
create function private.holds_any_role(p_roles public.app_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.role_grants g
    where g.user_id = (select auth.uid())
      and g.role = any (p_roles)
      and g.status = 'active'
      and g.valid_from <= now()
      and (g.valid_until is null or g.valid_until > now())
  );
$$;

create function private.require_role(
  p_roles public.app_role[],
  p_cohort_id uuid default null,
  p_track_id uuid default null,
  p_cohort_track_id uuid default null,
  p_pod_id uuid default null,
  p_repository_id uuid default null,
  p_project_id uuid default null
)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not private.user_has_role(
    v_actor, p_roles, p_cohort_id, p_track_id, p_cohort_track_id,
    p_pod_id, p_repository_id, p_project_id
  ) then
    raise exception 'Not authorized: requires an active % grant for this scope', p_roles
      using errcode = '42501';
  end if;

  return v_actor;
end;
$$;

alter table public.role_grants enable row level security;

create policy "role grants: users read own grants"
on public.role_grants for select to authenticated
using (user_id = (select auth.uid()));

create policy "role grants: governance and platform admins read grants"
on public.role_grants for select to authenticated
using (private.holds_any_role(array['governance', 'platform_admin']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Conflict declarations
-- ---------------------------------------------------------------------------

create table public.conflict_declarations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  subject_user_id uuid references public.profiles (id),
  repository_id uuid,
  project_id uuid,
  reason text not null check (char_length(reason) between 1 and 1000),
  declared_by uuid not null references public.profiles (id),
  declared_at timestamptz not null default now(),
  withdrawn_by uuid references public.profiles (id),
  withdrawn_at timestamptz,
  constraint conflict_declarations_single_subject_check
    check (num_nonnulls(subject_user_id, repository_id, project_id) = 1),
  constraint conflict_declarations_not_self_check
    check (subject_user_id is null or subject_user_id <> user_id),
  constraint conflict_declarations_withdrawal_check
    check ((withdrawn_at is null) = (withdrawn_by is null))
);

comment on table public.conflict_declarations is
  'Declared conflicts of interest. Checked by reviewer, appeal and evaluator assignment. repository_id and project_id foreign keys are added by their domain migrations.';

create index conflict_declarations_user_idx
  on public.conflict_declarations (user_id)
  where withdrawn_at is null;

create trigger conflict_declarations_forbid_delete
before delete on public.conflict_declarations
for each row execute function private.forbid_delete();

create function private.is_conflicted(
  p_user_id uuid,
  p_subject_user_id uuid default null,
  p_repository_id uuid default null,
  p_project_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (p_subject_user_id is not null and p_user_id = p_subject_user_id)
    or exists (
      select 1
      from public.conflict_declarations c
      where c.user_id = p_user_id
        and c.withdrawn_at is null
        and (
          (p_subject_user_id is not null and c.subject_user_id = p_subject_user_id)
          or (p_repository_id is not null and c.repository_id = p_repository_id)
          or (p_project_id is not null and c.project_id = p_project_id)
        )
    );
$$;

alter table public.conflict_declarations enable row level security;

create policy "conflict declarations: users read own"
on public.conflict_declarations for select to authenticated
using (user_id = (select auth.uid()) or declared_by = (select auth.uid()));

create policy "conflict declarations: users declare own conflicts"
on public.conflict_declarations for insert to authenticated
with check (user_id = (select auth.uid()) and declared_by = (select auth.uid()));

create policy "conflict declarations: oversight reads all"
on public.conflict_declarations for select to authenticated
using (private.holds_any_role(array['governance', 'verification_lead']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Versioned policies and the launch decision register
-- ---------------------------------------------------------------------------

create type public.policy_version_status as enum (
  'draft', 'in_review', 'approved', 'superseded', 'withdrawn'
);

create table public.policies (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{2,62}$'),
  title text not null check (char_length(title) between 1 and 200),
  description text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger policies_set_updated_at
before update on public.policies
for each row execute function private.set_updated_at();

create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references public.policies (id),
  version_number integer not null check (version_number > 0),
  status public.policy_version_status not null default 'draft',
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  unresolved_keys text[] not null default '{}',
  public_summary text,
  effective_from timestamptz,
  effective_to timestamptz,
  drafted_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint policy_versions_number_key unique (policy_id, version_number),
  constraint policy_versions_approval_check
    check (
      status not in ('approved', 'superseded')
      or (approved_by is not null and approved_at is not null and effective_from is not null)
    ),
  constraint policy_versions_independent_approval_check
    check (approved_by is null or approved_by <> drafted_by),
  constraint policy_versions_effective_range_check
    check (effective_to is null or effective_from is null or effective_to > effective_from),
  constraint policy_versions_no_overlap
    exclude using gist (
      policy_id with =,
      tstzrange(effective_from, effective_to) with &&
    ) where (status in ('approved', 'superseded'))
);

comment on column public.policy_versions.config is
  'Machine-readable rule values (tiers, rubric, terms). Operations read values through private.policy_value().';
comment on column public.policy_versions.unresolved_keys is
  'Dotted config paths that are still disputed, e.g. tiers.B1.xp. Operations that need them are blocked.';

create index policy_versions_active_idx
  on public.policy_versions (policy_id, effective_from desc)
  where status = 'approved';

create trigger policy_versions_set_updated_at
before update on public.policy_versions
for each row execute function private.set_updated_at();

create trigger policy_versions_forbid_delete
before delete on public.policy_versions
for each row execute function private.forbid_delete();

-- Approved versions are frozen; existing decisions keep their original reference.
create function private.guard_policy_version_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('draft', 'in_review') then
    return new;
  end if;

  if old.status = 'approved' and new.status = 'superseded'
     and new.effective_to is not null
     and (new.config, new.unresolved_keys, new.effective_from, new.approved_by, new.approved_at, new.drafted_by)
         is not distinct from
         (old.config, old.unresolved_keys, old.effective_from, old.approved_by, old.approved_at, old.drafted_by) then
    return new;
  end if;

  raise exception 'Policy version % is % and cannot be changed; draft a new version', old.id, old.status;
end;
$$;

create trigger policy_versions_guard_update
before update on public.policy_versions
for each row execute function private.guard_policy_version_update();

create table public.policy_version_comments (
  id uuid primary key default gen_random_uuid(),
  policy_version_id uuid not null references public.policy_versions (id),
  author_id uuid not null references public.profiles (id),
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index policy_version_comments_version_idx
  on public.policy_version_comments (policy_version_id, created_at);

create trigger policy_version_comments_forbid_change
before update or delete on public.policy_version_comments
for each row execute function private.forbid_change();

create type public.policy_decision_status as enum ('open', 'resolved');

create table public.policy_decisions (
  code text primary key check (code ~ '^D[0-9]{2}$'),
  title text not null,
  description text not null,
  required_control text not null,
  status public.policy_decision_status not null default 'open',
  resolved_by_version_id uuid references public.policy_versions (id),
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  resolution_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint policy_decisions_resolution_check
    check (
      (status = 'resolved')
      = (resolved_by_version_id is not null and resolved_by is not null and resolved_at is not null)
    )
);

comment on table public.policy_decisions is
  'Open launch decisions from the Feature Book. Operations that depend on an open decision call private.assert_decision_resolved() and fail instead of using a hidden default.';

create trigger policy_decisions_set_updated_at
before update on public.policy_decisions
for each row execute function private.set_updated_at();

create trigger policy_decisions_forbid_delete
before delete on public.policy_decisions
for each row execute function private.forbid_delete();

insert into public.policy_decisions (code, title, description, required_control) values
  ('D01', 'B1 contribution XP',
   'Quality tab says 100 XP; VC Policy says 150 XP. Council must approve one effective-dated value.',
   'Block B1 issuance until resolved.'),
  ('D02', 'Opening merchandise quantities',
   'AVAILABLE labels coexist with proposed quantities and draft quotations. Import as planning stock until actual receipt and independent QC.',
   'Block reservations against proposed units.'),
  ('D03', 'Cohort start and timezone',
   'Start date is unset. Sheet timezone is America/Los_Angeles; Asia/Kolkata is proposed and must be confirmed before calendar publication.',
   'Block calendar launch.'),
  ('D04', 'Approver roster and scope',
   'Name the operating owners, independent reviewers, appeals panel and grant approvers.',
   'Block privileged actions without named grants.'),
  ('D05', 'Reservation expiry and collection',
   'Choose hold duration, collection windows, cancellation cutoffs and size exchange rules before publishing offers.',
   'Block offer publication without terms.'),
  ('D06', 'Shared first-merge bonus',
   'Define whether and how a verified coauthor qualifies for the once-per-member first-merge bonus.',
   'Hold ambiguous bonus claims.'),
  ('D07', 'Consent and data retention',
   'Approve private evidence retention, public consent withdrawal, export retention and confidential case access rules.',
   'Approve before pilot data collection.'),
  ('D08', 'Authentication and GitHub access',
   'Select institutional identity provider, GitHub connection mode and approved minimum scopes.',
   'Required before integration build.'),
  ('D09', 'Notification channels',
   'In-app inbox is core. Confirm whether email reminders are needed and which events may be sent externally.',
   'No external channel assumed.'),
  ('D10', 'Pilot scale and service targets',
   'Use 100 students, 10 mentors and 20 concurrent active users as the initial test profile.',
   'Proposed test profile only.'),
  ('D11', 'Repository eligibility revocation',
   'Confirm handling of contributions merged before revocation but reviewed afterward.',
   'Hold ambiguous affected cases.'),
  ('D12', 'Graduate and college-exit terms',
   'Publish benefit eligibility and a reasonable redemption window before changing membership terms.',
   'Required before first graduation.');

create function private.assert_decision_resolved(p_code text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_decision public.policy_decisions;
begin
  select * into v_decision from public.policy_decisions where code = p_code;

  if v_decision.code is null then
    raise exception 'Unknown policy decision %', p_code;
  end if;

  if v_decision.status <> 'resolved' then
    raise exception 'Blocked: policy decision % (%) is unresolved', v_decision.code, v_decision.title
      using errcode = 'P0001', hint = v_decision.required_control;
  end if;
end;
$$;

create function private.active_policy_version(p_policy_key text, p_at timestamptz default now())
returns public.policy_versions
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_version public.policy_versions;
begin
  select pv.* into v_version
  from public.policy_versions pv
  join public.policies p on p.id = pv.policy_id
  where p.key = p_policy_key
    and pv.status in ('approved', 'superseded')
    and pv.effective_from <= p_at
    and (pv.effective_to is null or pv.effective_to > p_at);

  if v_version.id is null then
    raise exception 'Blocked: no approved % policy is effective at %', p_policy_key, p_at
      using errcode = 'P0001';
  end if;

  return v_version;
end;
$$;

-- Reads a required config value; disputed or missing values block the caller.
create function private.policy_value(p_version_id uuid, p_path text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_version public.policy_versions;
  v_key text := array_to_string(p_path, '.');
  v_value jsonb;
begin
  select * into v_version from public.policy_versions where id = p_version_id;

  if v_version.id is null then
    raise exception 'Unknown policy version %', p_version_id;
  end if;

  if exists (
    select 1 from unnest(v_version.unresolved_keys) k
    where v_key = k or v_key like k || '.%'
  ) then
    raise exception 'Blocked: policy value % is unresolved in policy version %', v_key, p_version_id
      using errcode = 'P0001';
  end if;

  v_value := v_version.config #> p_path;

  if v_value is null or v_value = 'null'::jsonb then
    raise exception 'Blocked: policy value % is not defined in policy version %', v_key, p_version_id
      using errcode = 'P0001';
  end if;

  return v_value;
end;
$$;

alter table public.policies enable row level security;
alter table public.policy_versions enable row level security;
alter table public.policy_version_comments enable row level security;
alter table public.policy_decisions enable row level security;

grant select on public.policies to anon;
grant select (id, policy_id, version_number, status, config, public_summary, effective_from, effective_to)
  on public.policy_versions to anon;
grant select on public.policy_decisions to anon;

create policy "policies: everyone reads policy catalogue"
on public.policies for select to anon, authenticated
using (true);

create policy "policy versions: everyone reads approved versions"
on public.policy_versions for select to anon, authenticated
using (status in ('approved', 'superseded'));

create policy "policy versions: governance reads all versions"
on public.policy_versions for select to authenticated
using (private.holds_any_role(array['governance']::public.app_role[]));

create policy "policy versions: governance drafts versions"
on public.policy_versions for insert to authenticated
with check (
  private.holds_any_role(array['governance']::public.app_role[])
  and drafted_by = (select auth.uid())
  and status in ('draft', 'in_review')
);

create policy "policy versions: governance edits unapproved versions"
on public.policy_versions for update to authenticated
using (
  private.holds_any_role(array['governance']::public.app_role[])
  and status in ('draft', 'in_review')
)
with check (status in ('draft', 'in_review', 'withdrawn'));

create policy "policies: governance manages catalogue"
on public.policies for insert to authenticated
with check (private.holds_any_role(array['governance']::public.app_role[]));

create policy "policy version comments: governance reads and writes"
on public.policy_version_comments for select to authenticated
using (private.holds_any_role(array['governance']::public.app_role[]));

create policy "policy version comments: governance comments"
on public.policy_version_comments for insert to authenticated
with check (
  private.holds_any_role(array['governance']::public.app_role[])
  and author_id = (select auth.uid())
);

create policy "policy decisions: everyone reads the decision register"
on public.policy_decisions for select to anon, authenticated
using (true);

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------

create table public.audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid references public.profiles (id),
  actor_role text not null default coalesce(auth.role(), current_user::text),
  action text not null check (action ~ '^[a-z][a-z0-9_.]*$'),
  entity_table text not null,
  entity_id uuid,
  entity_key text,
  cohort_id uuid,
  reason text,
  policy_version_id uuid references public.policy_versions (id),
  request_id text,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object')
);

comment on table public.audit_events is
  'Append-only business event log. Stores actor, reason, scope and policy version; never secrets or full personal payloads. cohort_id foreign key is added by the cohorts migration.';

create index audit_events_entity_idx on public.audit_events (entity_table, entity_id, occurred_at);
create index audit_events_actor_idx on public.audit_events (actor_id, occurred_at);
create index audit_events_cohort_idx on public.audit_events (cohort_id, occurred_at);
create index audit_events_occurred_idx on public.audit_events (occurred_at);

create trigger audit_events_forbid_change
before update or delete on public.audit_events
for each row execute function private.forbid_change();

create function private.record_audit(
  p_action text,
  p_entity_table text,
  p_entity_id uuid,
  p_cohort_id uuid default null,
  p_reason text default null,
  p_policy_version_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_request_id text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_events (
    actor_id, action, entity_table, entity_id, cohort_id, reason,
    policy_version_id, metadata, request_id
  )
  values (
    (select auth.uid()), p_action, p_entity_table, p_entity_id, p_cohort_id, p_reason,
    p_policy_version_id, coalesce(p_metadata, '{}'::jsonb), p_request_id
  );
$$;

-- Generic change log for configuration tables. Records which columns changed,
-- not their values, to keep personal data out of the audit trail.
create function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_changed text[];
  v_id uuid;
begin
  if tg_op = 'UPDATE' then
    select coalesce(array_agg(key order by key), '{}') into v_changed
    from jsonb_each(v_new) n
    where n.value is distinct from v_old -> n.key
      and n.key not in ('updated_at');
    if cardinality(v_changed) = 0 then
      return new;
    end if;
  end if;

  begin
    v_id := (v_row ->> 'id')::uuid;
  exception when others then
    v_id := null;
  end;

  insert into public.audit_events (actor_id, action, entity_table, entity_id, entity_key, cohort_id, metadata)
  values (
    (select auth.uid()),
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    v_id,
    case when v_id is null then coalesce(v_row ->> 'code', v_row ->> 'key') end,
    case when tg_table_name = 'cohorts' then v_id
         else nullif(v_row ->> 'cohort_id', '')::uuid end,
    jsonb_build_object('changed_columns', coalesce(to_jsonb(v_changed), '[]'::jsonb))
  );

  return coalesce(new, old);
end;
$$;

create trigger role_grants_audit
after insert or update on public.role_grants
for each row execute function private.audit_row_change();

create trigger policy_versions_audit
after insert or update on public.policy_versions
for each row execute function private.audit_row_change();

create trigger policy_decisions_audit
after update on public.policy_decisions
for each row execute function private.audit_row_change();

alter table public.audit_events enable row level security;

create policy "audit events: governance reads audit scope"
on public.audit_events for select to authenticated
using (
  private.has_role(array['governance']::public.app_role[], cohort_id)
);

-- ---------------------------------------------------------------------------
-- Commands: grants and policy approval
-- ---------------------------------------------------------------------------

create function public.request_role_grant(
  p_user_id uuid,
  p_role public.app_role,
  p_scope_type public.grant_scope_type,
  p_scope_id uuid,
  p_reason text,
  p_valid_until timestamptz default null,
  p_is_senior boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance', 'platform_admin']::public.app_role[]);
  v_id uuid;
begin
  insert into public.role_grants (
    user_id, role, scope_type, scope_id, reason, valid_until, is_senior, requested_by
  )
  values (p_user_id, p_role, p_scope_type, p_scope_id, p_reason, p_valid_until, p_is_senior, v_actor)
  returning id into v_id;

  return v_id;
end;
$$;

create function public.decide_role_grant(p_grant_id uuid, p_approve boolean, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance']::public.app_role[]);
  v_grant public.role_grants;
begin
  select * into v_grant from public.role_grants where id = p_grant_id for update;

  if v_grant.id is null or v_grant.status <> 'pending_approval' then
    raise exception 'Role grant % is not awaiting approval', p_grant_id;
  end if;

  if v_actor in (v_grant.user_id, v_grant.requested_by) then
    raise exception 'Separation of duties: the grantee or requester cannot decide this grant'
      using errcode = '42501';
  end if;

  if p_reason is null or char_length(p_reason) = 0 then
    raise exception 'A decision reason is required';
  end if;

  update public.role_grants
  set status = case when p_approve then 'active' else 'rejected' end::public.role_grant_status,
      decided_by = v_actor,
      decided_at = now(),
      decision_reason = p_reason
  where id = p_grant_id;
end;
$$;

create function public.revoke_role_grant(p_grant_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance', 'platform_admin']::public.app_role[]);
  v_grant public.role_grants;
begin
  select * into v_grant from public.role_grants where id = p_grant_id for update;

  if v_grant.id is null or v_grant.status <> 'active' then
    raise exception 'Role grant % is not active', p_grant_id;
  end if;

  if v_grant.user_id = v_actor then
    raise exception 'Separation of duties: revoke your own grant through another approver'
      using errcode = '42501';
  end if;

  update public.role_grants
  set status = 'revoked', revoked_by = v_actor, revoked_at = now(), revoke_reason = p_reason
  where id = p_grant_id;
end;
$$;

create function public.approve_policy_version(
  p_version_id uuid,
  p_effective_from timestamptz,
  p_resolves_decisions text[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance']::public.app_role[]);
  v_version public.policy_versions;
begin
  select * into v_version from public.policy_versions where id = p_version_id for update;

  if v_version.id is null or v_version.status not in ('draft', 'in_review') then
    raise exception 'Policy version % is not awaiting approval', p_version_id;
  end if;

  if v_version.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve this policy version'
      using errcode = '42501';
  end if;

  if p_effective_from < now() - interval '5 minutes' then
    raise exception 'Policies cannot take effect retroactively';
  end if;

  update public.policy_versions
  set status = 'superseded', effective_to = p_effective_from
  where policy_id = v_version.policy_id
    and status = 'approved'
    and effective_to is null;

  update public.policy_versions
  set status = 'approved', approved_by = v_actor, approved_at = now(), effective_from = p_effective_from
  where id = p_version_id;

  update public.policy_decisions
  set status = 'resolved',
      resolved_by_version_id = p_version_id,
      resolved_by = v_actor,
      resolved_at = now()
  where code = any (p_resolves_decisions)
    and status = 'open';

  perform private.record_audit(
    'policy.version.approved', 'policy_versions', p_version_id, null, null, p_version_id,
    jsonb_build_object('resolves_decisions', to_jsonb(p_resolves_decisions))
  );
end;
$$;

grant execute on function public.request_role_grant(uuid, public.app_role, public.grant_scope_type, uuid, text, timestamptz, boolean) to authenticated;
grant execute on function public.decide_role_grant(uuid, boolean, text) to authenticated;
grant execute on function public.revoke_role_grant(uuid, text) to authenticated;
grant execute on function public.approve_policy_version(uuid, timestamptz, text[]) to authenticated;

grant execute on all functions in schema private to authenticated, service_role;
