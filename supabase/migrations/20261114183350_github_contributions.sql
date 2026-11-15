-- GitHub identities, repositories and effective-dated eligibility, curated
-- issues and claims, webhook deliveries, pull requests and contribution claims.
-- Integration workers write GitHub evidence with the service role; nothing in
-- this domain can authorize XP or VC.

-- ---------------------------------------------------------------------------
-- GitHub accounts
-- ---------------------------------------------------------------------------

create type public.github_account_status as enum ('active', 'unlinked', 'duplicate_review');

create table public.github_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  github_user_id bigint not null check (github_user_id > 0),
  login text not null check (char_length(login) between 1 and 39),
  status public.github_account_status not null default 'active',
  linked_at timestamptz not null default now(),
  unlinked_at timestamptz,
  unlink_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint github_accounts_unlinked_check
    check ((status = 'unlinked') = (unlinked_at is not null and unlink_reason is not null))
);

comment on table public.github_accounts is
  'Award identity uses the immutable github_user_id, never the login. Written by the server-side GitHub integration (decision D08).';

create unique index github_accounts_one_active_per_user_idx
  on public.github_accounts (user_id)
  where status = 'active';
create unique index github_accounts_github_user_idx
  on public.github_accounts (github_user_id)
  where status <> 'unlinked';

create trigger github_accounts_set_updated_at
before update on public.github_accounts
for each row execute function private.set_updated_at();

create trigger github_accounts_forbid_delete
before delete on public.github_accounts
for each row execute function private.forbid_delete();

create table public.github_login_history (
  id uuid primary key default gen_random_uuid(),
  github_account_id uuid not null references public.github_accounts (id),
  login text not null,
  observed_at timestamptz not null default now(),
  constraint github_login_history_key unique (github_account_id, login)
);

create trigger github_login_history_forbid_change
before update or delete on public.github_login_history
for each row execute function private.forbid_change();

create function private.guard_github_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.assert_decision_resolved('D08');
  elsif (new.user_id, new.github_user_id) is distinct from (old.user_id, old.github_user_id) then
    raise exception 'GitHub identity links are immutable; unlink and link again';
  end if;

  if tg_op = 'INSERT' or new.login is distinct from old.login then
    insert into public.github_login_history (github_account_id, login)
    values (new.id, new.login)
    on conflict (github_account_id, login) do nothing;
  end if;

  return new;
end;
$$;

create trigger github_accounts_guard
after insert or update on public.github_accounts
for each row execute function private.guard_github_account();

create function private.user_github_ids(p_user_id uuid)
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select github_user_id from public.github_accounts
  where user_id = p_user_id and status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- Repositories and effective-dated eligibility
-- ---------------------------------------------------------------------------

create type public.repository_category as enum ('practice', 'listed', 'verified');
create type public.sync_status as enum ('ok', 'retrying', 'rate_limited', 'unavailable', 'manual_review');

create table public.repositories (
  id uuid primary key default gen_random_uuid(),
  github_repo_id bigint not null unique check (github_repo_id > 0),
  full_name text not null check (char_length(full_name) between 3 and 140),
  html_url text not null,
  is_archived boolean not null default false,
  is_deleted boolean not null default false,
  sync_status public.sync_status not null default 'ok',
  last_synced_at timestamptz,
  last_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index repositories_full_name_idx on public.repositories (lower(full_name));

create trigger repositories_set_updated_at
before update on public.repositories
for each row execute function private.set_updated_at();

create trigger repositories_forbid_delete
before delete on public.repositories
for each row execute function private.forbid_delete();

alter table public.conflict_declarations
  add constraint conflict_declarations_repository_id_fkey
  foreign key (repository_id) references public.repositories (id);

create table public.repository_classifications (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories (id),
  category public.repository_category not null,
  effective_period tstzrange not null check (not isempty(effective_period) and lower(effective_period) is not null),
  reason text not null check (char_length(reason) between 1 and 2000),
  policy_version_id uuid references public.policy_versions (id),
  decided_by uuid not null references public.profiles (id),
  ended_by uuid references public.profiles (id),
  end_reason text,
  is_revocation boolean not null default false,
  created_at timestamptz not null default now(),
  constraint repository_classifications_no_overlap
    exclude using gist (repository_id with =, effective_period with &&),
  constraint repository_classifications_end_check
    check ((upper_inf(effective_period)) = (ended_by is null and end_reason is null)),
  constraint repository_classifications_revocation_check
    check (not is_revocation or not upper_inf(effective_period))
);

comment on table public.repository_classifications is
  'Repository category over time. Contribution eligibility is evaluated at the PR merge time; periods never start in the past, so newly verified repositories never retro-credit older PRs.';

create function private.guard_repository_classification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Repository eligibility history cannot be deleted';
  end if;

  if tg_op = 'INSERT' then
    if lower(new.effective_period) < now() - interval '5 minutes' then
      raise exception 'Repository eligibility cannot start retroactively';
    end if;
    return new;
  end if;

  if not upper_inf(old.effective_period)
     or lower(new.effective_period) <> lower(old.effective_period)
     or (new.repository_id, new.category, new.reason, new.decided_by, new.policy_version_id)
        is distinct from (old.repository_id, old.category, old.reason, old.decided_by, old.policy_version_id) then
    raise exception 'Repository eligibility periods can only be ended once';
  end if;

  if upper(new.effective_period) < now() - interval '5 minutes' then
    raise exception 'Repository eligibility cannot end retroactively';
  end if;

  return new;
end;
$$;

create trigger repository_classifications_guard
before insert or update or delete on public.repository_classifications
for each row execute function private.guard_repository_classification();

create function private.repository_classification_at(p_repository_id uuid, p_at timestamptz)
returns public.repository_classifications
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.repository_classifications
  where repository_id = p_repository_id and effective_period @> p_at;
$$;

create function private.apply_repository_classification(
  p_repository_id uuid,
  p_category public.repository_category,
  p_reason text,
  p_effective_from timestamptz,
  p_actor uuid,
  p_policy_version_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.repository_classifications;
  v_id uuid;
begin
  select * into v_current from public.repository_classifications
  where repository_id = p_repository_id and upper_inf(effective_period)
  for update;

  if v_current.id is not null then
    if v_current.category = p_category then
      raise exception 'Repository is already %', p_category;
    end if;

    update public.repository_classifications
    set effective_period = tstzrange(lower(effective_period), p_effective_from),
        ended_by = p_actor,
        end_reason = p_reason,
        is_revocation = (v_current.category = 'verified')
    where id = v_current.id;
  end if;

  insert into public.repository_classifications (
    repository_id, category, effective_period, reason, policy_version_id, decided_by
  )
  values (
    p_repository_id, p_category, tstzrange(p_effective_from, null), p_reason, p_policy_version_id, p_actor
  )
  returning id into v_id;

  perform private.record_audit(
    'repository.classified', 'repository_classifications', v_id, null, p_reason, p_policy_version_id,
    jsonb_build_object('category', p_category, 'previous', v_current.category)
  );

  return v_id;
end;
$$;

create function public.classify_repository(
  p_repository_id uuid,
  p_category public.repository_category,
  p_reason text,
  p_effective_from timestamptz default now(),
  p_policy_version_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(
    array['technical_lead', 'verification_lead']::public.app_role[],
    null, null, null, null, p_repository_id
  );
begin
  return private.apply_repository_classification(
    p_repository_id, p_category, p_reason, p_effective_from, v_actor, p_policy_version_id
  );
end;
$$;

grant execute on function public.classify_repository(uuid, public.repository_category, text, timestamptz, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Curated issues and local claims
-- ---------------------------------------------------------------------------

create type public.curated_issue_status as enum ('open', 'closed', 'stale');

create table public.curated_issues (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories (id),
  github_issue_number integer not null check (github_issue_number > 0),
  title text not null check (char_length(title) between 1 and 300),
  html_url text not null,
  track_id uuid references public.tracks (id),
  difficulty public.mission_difficulty,
  scope_notes text,
  setup_notes text,
  acceptance_criteria text,
  status public.curated_issue_status not null default 'open',
  curated_by uuid references public.profiles (id),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint curated_issues_key unique (repository_id, github_issue_number)
);

create index curated_issues_filter_idx on public.curated_issues (status, track_id, difficulty);

create trigger curated_issues_set_updated_at
before update on public.curated_issues
for each row execute function private.set_updated_at();

create type public.issue_claim_status as enum ('active', 'released', 'expired', 'completed');

create table public.issue_claims (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.curated_issues (id),
  membership_id uuid not null references public.cohort_memberships (id),
  status public.issue_claim_status not null default 'active',
  note text check (char_length(note) <= 1000),
  claimed_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  constraint issue_claims_expiry_check check (expires_at > claimed_at),
  constraint issue_claims_end_check check ((status = 'active') = (ended_at is null))
);

comment on table public.issue_claims is
  'Local coordination only, not an upstream assignment. Every claim expires so a stale claim cannot block an issue forever.';

create unique index issue_claims_one_active_idx on public.issue_claims (issue_id) where status = 'active';
create index issue_claims_membership_idx on public.issue_claims (membership_id);

create trigger issue_claims_forbid_delete
before delete on public.issue_claims
for each row execute function private.forbid_delete();

create function public.claim_issue(p_issue_id uuid, p_membership_id uuid, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_policy public.policy_versions;
  v_days integer;
  v_id uuid;
begin
  if not private.owns_membership(p_membership_id) then
    raise exception 'Claims are made from your own membership' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.cohort_memberships where id = p_membership_id and status = 'active'
  ) then
    raise exception 'Only active members can claim issues';
  end if;

  v_policy := private.active_policy_version('issue_claims');
  v_days := (private.policy_value(v_policy.id, array['claim_days']))::integer;

  perform 1 from public.curated_issues where id = p_issue_id and status = 'open' for update;
  if not found then
    raise exception 'Issue % is not open', p_issue_id;
  end if;

  update public.issue_claims
  set status = 'expired', ended_at = now()
  where issue_id = p_issue_id and status = 'active' and expires_at <= now();

  insert into public.issue_claims (issue_id, membership_id, note, expires_at)
  values (p_issue_id, p_membership_id, p_note, now() + make_interval(days => v_days))
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.claim_issue(uuid, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Webhook deliveries and pull requests
-- ---------------------------------------------------------------------------

create type public.delivery_status as enum ('pending', 'processed', 'failed', 'ignored');

create table public.github_webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  delivery_id text not null unique,
  event text not null,
  action text,
  signature_verified boolean not null,
  payload jsonb not null,
  status public.delivery_status not null default 'pending',
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

comment on table public.github_webhook_deliveries is
  'Idempotent by GitHub delivery id; retries and replays never create duplicate records. Service role only.';

create index github_webhook_deliveries_pending_idx
  on public.github_webhook_deliveries (received_at)
  where status in ('pending', 'failed');

create type public.pull_request_state as enum ('open', 'closed', 'merged');

create table public.pull_requests (
  id uuid primary key default gen_random_uuid(),
  repository_id uuid not null references public.repositories (id),
  github_pr_id bigint not null unique check (github_pr_id > 0),
  number integer not null check (number > 0),
  title text not null,
  html_url text not null,
  author_github_user_id bigint not null check (author_github_user_id > 0),
  state public.pull_request_state not null,
  merged_at timestamptz,
  closed_at timestamptz,
  merge_commit_sha text check (merge_commit_sha ~ '^[0-9a-f]{40}$'),
  sync_status public.sync_status not null default 'ok',
  last_synced_at timestamptz,
  last_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pull_requests_number_key unique (repository_id, number),
  constraint pull_requests_merged_check check ((state = 'merged') = (merged_at is not null)),
  constraint pull_requests_closed_check check (state = 'open' or closed_at is not null)
);

comment on constraint pull_requests_merged_check on public.pull_requests is
  'A closed PR is not merged. Only merged_at proves a merge.';

create index pull_requests_author_idx on public.pull_requests (author_github_user_id);

create trigger pull_requests_set_updated_at
before update on public.pull_requests
for each row execute function private.set_updated_at();

create trigger pull_requests_forbid_delete
before delete on public.pull_requests
for each row execute function private.forbid_delete();

create function private.guard_pull_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.repository_id, new.github_pr_id, new.number, new.author_github_user_id)
     is distinct from (old.repository_id, old.github_pr_id, old.number, old.author_github_user_id) then
    raise exception 'Pull request identity is immutable';
  end if;

  if old.state = 'merged' and (new.state <> 'merged' or new.merged_at <> old.merged_at) then
    raise exception 'Merge evidence is immutable once recorded';
  end if;

  return new;
end;
$$;

create trigger pull_requests_guard
before update on public.pull_requests
for each row execute function private.guard_pull_request();

create table public.pull_request_coauthors (
  pull_request_id uuid not null references public.pull_requests (id),
  github_user_id bigint not null check (github_user_id > 0),
  source text not null check (source in ('commit_trailer', 'manual')),
  created_at timestamptz not null default now(),
  primary key (pull_request_id, github_user_id)
);

-- ---------------------------------------------------------------------------
-- Contribution claims
-- ---------------------------------------------------------------------------

create type public.contribution_claim_status as enum (
  'tracking', 'submitted', 'evidence_checks', 'in_review', 'awaiting_signoff',
  'approved', 'needs_evidence', 'held', 'declined', 'withdrawn'
);

create table public.contribution_claims (
  id uuid primary key default gen_random_uuid(),
  pull_request_id uuid not null unique references public.pull_requests (id),
  claimant_membership_id uuid not null references public.cohort_memberships (id),
  cohort_id uuid not null references public.cohorts (id),
  issue_id uuid references public.curated_issues (id),
  status public.contribution_claim_status not null default 'tracking',
  issue_context text check (char_length(issue_context) <= 10000),
  test_notes text check (char_length(test_notes) <= 10000),
  attribution_notes text check (char_length(attribution_notes) <= 10000),
  safe_explanation text check (char_length(safe_explanation) <= 2000),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.contribution_claims is
  'One claim per pull request (repository + PR identify one award). safe_explanation is the student-visible status reason.';

create index contribution_claims_membership_idx on public.contribution_claims (claimant_membership_id);
create index contribution_claims_queue_idx on public.contribution_claims (cohort_id, status, submitted_at);

create trigger contribution_claims_set_updated_at
before update on public.contribution_claims
for each row execute function private.set_updated_at();

create trigger contribution_claims_forbid_delete
before delete on public.contribution_claims
for each row execute function private.forbid_delete();

create type public.claim_author_role as enum ('author', 'coauthor');

create table public.contribution_claim_authors (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  user_id uuid not null references public.profiles (id),
  github_account_id uuid not null references public.github_accounts (id),
  role public.claim_author_role not null,
  verified_by uuid references public.profiles (id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint contribution_claim_authors_user_key unique (claim_id, user_id),
  constraint contribution_claim_authors_account_key unique (claim_id, github_account_id),
  constraint contribution_claim_authors_verification_check
    check ((verified_by is null) = (verified_at is null)),
  constraint contribution_claim_authors_independent_check
    check (verified_by is null or verified_by <> user_id)
);

create unique index contribution_claim_authors_one_author_idx
  on public.contribution_claim_authors (claim_id)
  where role = 'author';
create index contribution_claim_authors_user_idx on public.contribution_claim_authors (user_id);

create trigger contribution_claim_authors_forbid_delete
before delete on public.contribution_claim_authors
for each row execute function private.forbid_delete();

create table public.claim_status_events (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  from_status public.contribution_claim_status,
  to_status public.contribution_claim_status not null,
  safe_explanation text,
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index claim_status_events_claim_idx on public.claim_status_events (claim_id, created_at);

create trigger claim_status_events_forbid_change
before update or delete on public.claim_status_events
for each row execute function private.forbid_change();

create function private.validate_new_claim(
  p_pull_request_id uuid,
  p_membership_id uuid,
  p_cohort_id uuid
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pr public.pull_requests;
  v_membership public.cohort_memberships;
begin
  select * into v_pr from public.pull_requests where id = p_pull_request_id;
  select * into v_membership from public.cohort_memberships where id = p_membership_id;

  if v_membership.cohort_id is distinct from p_cohort_id then
    raise exception 'Claim cohort must match the claimant membership';
  end if;

  if v_membership.status not in ('active', 'graduated') then
    raise exception 'Only current members and graduates can claim contributions';
  end if;

  if not exists (
    select 1 from public.github_accounts ga
    where ga.user_id = v_membership.user_id
      and ga.status = 'active'
      and (ga.github_user_id = v_pr.author_github_user_id
           or exists (
             select 1 from public.pull_request_coauthors c
             where c.pull_request_id = v_pr.id and c.github_user_id = ga.github_user_id
           ))
  ) then
    raise exception 'The claimant''s linked GitHub account is not an author of this pull request';
  end if;
end;
$$;

create function private.pull_request_is_merged(p_pull_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pull_requests where id = p_pull_request_id and state = 'merged'
  );
$$;

-- Security invoker so private.is_api_write() can tell direct claimant writes
-- apart from verification commands.
create function private.guard_contribution_claim()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.validate_new_claim(new.pull_request_id, new.claimant_membership_id, new.cohort_id);

    if new.status not in ('tracking', 'submitted') then
      raise exception 'Claims start as tracking or submitted';
    end if;
  else
    if (new.pull_request_id, new.claimant_membership_id, new.cohort_id)
       is distinct from (old.pull_request_id, old.claimant_membership_id, old.cohort_id) then
      raise exception 'Claim identity cannot change';
    end if;

    if private.is_api_write() then
      if new.safe_explanation is distinct from old.safe_explanation then
        raise exception 'Status explanations are written by verification staff';
      end if;
      if new.status is distinct from old.status
         and not (
           (old.status in ('tracking', 'needs_evidence') and new.status = 'submitted')
           or (old.status not in ('approved', 'declined', 'withdrawn') and new.status = 'withdrawn')
         ) then
        raise exception 'Claimants cannot move a claim from % to %', old.status, new.status;
      end if;
      if old.status not in ('tracking', 'needs_evidence', 'submitted')
         and (new.issue_context, new.test_notes, new.attribution_notes, new.issue_id)
             is distinct from (old.issue_context, old.test_notes, old.attribution_notes, old.issue_id) then
        raise exception 'Claim context is locked during review';
      end if;
    end if;
  end if;

  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status <> 'submitted') then
    if not private.pull_request_is_merged(new.pull_request_id) then
      raise exception 'An unmerged pull request can be tracked but not submitted';
    end if;
    new.submitted_at := coalesce(new.submitted_at, now());
  end if;

  return new;
end;
$$;

create trigger contribution_claims_guard
before insert or update on public.contribution_claims
for each row execute function private.guard_contribution_claim();

create function private.after_contribution_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_account public.github_accounts;
begin
  if tg_op = 'INSERT' then
    select m.user_id into v_user from public.cohort_memberships m where m.id = new.claimant_membership_id;
    select * into v_account from public.github_accounts where user_id = v_user and status = 'active';

    insert into public.contribution_claim_authors (claim_id, user_id, github_account_id, role)
    values (
      new.id, v_user, v_account.id,
      case when v_account.github_user_id = (select author_github_user_id from public.pull_requests where id = new.pull_request_id)
           then 'author' else 'coauthor' end::public.claim_author_role
    );
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.claim_status_events (claim_id, from_status, to_status, safe_explanation, actor_id)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      new.safe_explanation,
      (select auth.uid())
    );
  end if;

  return new;
end;
$$;

create trigger contribution_claims_after
after insert or update on public.contribution_claims
for each row execute function private.after_contribution_claim();

create function private.is_claim_author(p_claim_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contribution_claim_authors a
    where a.claim_id = p_claim_id and a.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.github_accounts enable row level security;
alter table public.github_login_history enable row level security;
alter table public.repositories enable row level security;
alter table public.repository_classifications enable row level security;
alter table public.curated_issues enable row level security;
alter table public.issue_claims enable row level security;
alter table public.github_webhook_deliveries enable row level security;
alter table public.pull_requests enable row level security;
alter table public.pull_request_coauthors enable row level security;
alter table public.contribution_claims enable row level security;
alter table public.contribution_claim_authors enable row level security;
alter table public.claim_status_events enable row level security;

create policy "github accounts: users read own"
on public.github_accounts for select to authenticated
using (user_id = (select auth.uid()));

create policy "github accounts: verification staff read"
on public.github_accounts for select to authenticated
using (private.holds_any_role(array['verification_lead', 'scorer', 'appeals_panel', 'governance']::public.app_role[]));

create policy "github login history: owners and verification staff read"
on public.github_login_history for select to authenticated
using (
  exists (select 1 from public.github_accounts a where a.id = github_account_id and a.user_id = (select auth.uid()))
  or private.holds_any_role(array['verification_lead', 'scorer', 'appeals_panel', 'governance']::public.app_role[])
);

create policy "repositories: authenticated users read"
on public.repositories for select to authenticated
using (true);

create policy "repository classifications: authenticated users read"
on public.repository_classifications for select to authenticated
using (true);

create policy "curated issues: authenticated users read"
on public.curated_issues for select to authenticated
using (true);

create policy "curated issues: curators manage"
on public.curated_issues for all to authenticated
using (
  private.has_role(array['track_lead', 'technical_lead']::public.app_role[], null, track_id, null, null, repository_id)
)
with check (
  private.has_role(array['track_lead', 'technical_lead']::public.app_role[], null, track_id, null, null, repository_id)
);

create policy "issue claims: authenticated users see claim status"
on public.issue_claims for select to authenticated
using (true);

create policy "issue claims: members release own claims"
on public.issue_claims for update to authenticated
using (private.owns_membership(membership_id) and status = 'active')
with check (private.owns_membership(membership_id) and status in ('released', 'completed'));

create function private.is_pull_request_author(p_pull_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.github_accounts ga
    where ga.user_id = (select auth.uid())
      and ga.status = 'active'
      and (
        exists (select 1 from public.pull_requests pr
                where pr.id = p_pull_request_id and pr.author_github_user_id = ga.github_user_id)
        or exists (select 1 from public.pull_request_coauthors c
                   where c.pull_request_id = p_pull_request_id and c.github_user_id = ga.github_user_id)
      )
  );
$$;

create policy "pull requests: authors read own"
on public.pull_requests for select to authenticated
using (private.is_pull_request_author(id));

create policy "pull requests: contribution staff read"
on public.pull_requests for select to authenticated
using (
  private.holds_any_role(
    array['verification_lead', 'scorer', 'appeals_panel', 'technical_lead', 'governance']::public.app_role[]
  )
);

create policy "pull request coauthors: authors and contribution staff read"
on public.pull_request_coauthors for select to authenticated
using (
  private.is_pull_request_author(pull_request_id)
  or private.holds_any_role(
    array['verification_lead', 'scorer', 'appeals_panel', 'technical_lead', 'governance']::public.app_role[]
  )
);

create policy "claims: authors read own"
on public.contribution_claims for select to authenticated
using (private.is_claim_author(id));

create policy "claims: members create own"
on public.contribution_claims for insert to authenticated
with check (private.owns_membership(claimant_membership_id));

create policy "claims: claimants update own"
on public.contribution_claims for update to authenticated
using (private.owns_membership(claimant_membership_id))
with check (private.owns_membership(claimant_membership_id));

create policy "claims: verification leads and governance read scoped"
on public.contribution_claims for select to authenticated
using (private.has_role(array['verification_lead', 'governance']::public.app_role[], cohort_id));

create policy "claim authors: readers of the claim"
on public.contribution_claim_authors for select to authenticated
using (exists (select 1 from public.contribution_claims c where c.id = claim_id));

create policy "claim status events: readers of the claim"
on public.claim_status_events for select to authenticated
using (exists (select 1 from public.contribution_claims c where c.id = claim_id));

grant execute on all functions in schema private to authenticated, service_role;
