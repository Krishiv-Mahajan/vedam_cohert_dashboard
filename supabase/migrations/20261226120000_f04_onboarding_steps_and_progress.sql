-- Migration: 20261226120000_f04_onboarding_steps_and_progress.sql
-- F04: Account-persisted onboarding checklist steps and student completion tracking.
-- Replaces the static hardcoded 8-item client checklist and localStorage persistence
-- with cohort/global configurable steps and per-membership completion records.

create table if not exists public.onboarding_steps (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid null references public.cohorts (id) on delete cascade,
  slug text not null,
  category text not null check (category in ('environment', 'git', 'runtime', 'verification')),
  title text not null check (char_length(trim(title)) between 3 and 160),
  description text not null check (char_length(trim(description)) between 5 and 2000),
  command_snippet text null check (command_snippet is null or char_length(command_snippet) <= 1000),
  required boolean not null default true,
  sort_order integer not null default 100,
  is_active boolean not null default true,
  created_by uuid null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists onboarding_steps_scope_slug_idx
  on public.onboarding_steps (
    coalesce(cohort_id, '00000000-0000-0000-0000-000000000000'::uuid),
    slug
  );

create index if not exists onboarding_steps_cohort_active_sort_idx
  on public.onboarding_steps (cohort_id, is_active, sort_order, created_at);

drop trigger if exists onboarding_steps_set_updated_at on public.onboarding_steps;
create trigger onboarding_steps_set_updated_at
before update on public.onboarding_steps
for each row execute function private.set_updated_at();

create table if not exists public.onboarding_step_completions (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id) on delete cascade,
  step_id uuid not null references public.onboarding_steps (id) on delete cascade,
  completed_at timestamptz not null default now(),
  completed_by uuid not null references auth.users (id),
  constraint onboarding_step_completions_unique unique (membership_id, step_id)
);

create index if not exists onboarding_step_completions_membership_idx
  on public.onboarding_step_completions (membership_id);

create index if not exists onboarding_step_completions_step_idx
  on public.onboarding_step_completions (step_id);

alter table public.onboarding_steps enable row level security;
alter table public.onboarding_step_completions enable row level security;

-- Read access for onboarding_steps:
-- 1) Active global steps (cohort_id is null) are readable by any authenticated user.
-- 2) Active cohort-scoped steps are readable by cohort members and scoped/global staff.
-- 3) Inactive steps are readable only by authorized programme/cohort staff.
drop policy if exists "onboarding_steps: authenticated read active or staff" on public.onboarding_steps;
create policy "onboarding_steps: authenticated read active or staff"
on public.onboarding_steps
for select
to authenticated
using (
  (
    is_active = true
    and (
      cohort_id is null
      or private.is_cohort_member(cohort_id)
      or private.has_role(
        array[
          'platform_admin',
          'governance',
          'curriculum_lead',
          'track_lead',
          'mentor',
          'event_operations'
        ]::public.app_role[],
        cohort_id
      )
    )
  )
  or private.has_role(
    array['platform_admin', 'governance', 'curriculum_lead']::public.app_role[],
    cohort_id
  )
);

-- Read access for onboarding_step_completions:
-- Students can read their own membership completions; supervisors and admin staff can read scoped completions.
drop policy if exists "onboarding_step_completions: owners and staff read" on public.onboarding_step_completions;
create policy "onboarding_step_completions: owners and staff read"
on public.onboarding_step_completions
for select
to authenticated
using (
  private.owns_membership(membership_id)
  or private.can_supervise_membership(membership_id)
  or exists (
    select 1
    from public.cohort_memberships m
    where m.id = membership_id
      and private.has_role(
        array['platform_admin', 'governance', 'curriculum_lead']::public.app_role[],
        m.cohort_id
      )
  )
);

-- Seed the 8 baseline programme-wide onboarding steps (cohort_id IS NULL)
insert into public.onboarding_steps (
  cohort_id,
  slug,
  category,
  title,
  description,
  command_snippet,
  required,
  sort_order,
  is_active
)
values
  (
    null,
    'terminal-shell',
    'environment',
    'Configure Unix Terminal & Shell',
    'Ensure a POSIX-compliant terminal environment (macOS Terminal/iTerm2, Linux bash/zsh, or Windows WSL2).',
    'echo $SHELL && uname -a',
    true,
    10,
    true
  ),
  (
    null,
    'git-config',
    'git',
    'Configure Git Identity & Line Endings',
    'Configure your Git user name, registered email address, and global line ending preferences.',
    'git config --global user.name "Your Name" && git config --global user.email "your.email@vedam.org"',
    true,
    20,
    true
  ),
  (
    null,
    'ssh-key',
    'git',
    'Generate and Test SSH Key',
    'Create an Ed25519 SSH keypair for authenticating repository pushes and verify connectivity.',
    'ssh-keygen -t ed25519 -C "your.email@vedam.org" && ssh -T git@github.com',
    true,
    30,
    true
  ),
  (
    null,
    'editor-setup',
    'environment',
    'Install Code Editor & Extensions',
    'Install your development editor (VS Code, Cursor, Neovim) with TypeScript, ESLint, and Prettier formatting.',
    null,
    true,
    40,
    true
  ),
  (
    null,
    'node-runtime',
    'runtime',
    'Install Node.js & npm Package Manager',
    'Install LTS Node.js (v20+ or v22+) and verify that npm is accessible on your system PATH.',
    'node -v && npm -v',
    true,
    50,
    true
  ),
  (
    null,
    'docker-runtime',
    'runtime',
    'Install Container Runtime (Docker / Podman)',
    'Install Docker Desktop, OrbStack, or Podman for running local PostgreSQL databases and service containers.',
    'docker --version && docker compose version',
    true,
    60,
    true
  ),
  (
    null,
    'supabase-cli',
    'runtime',
    'Install Supabase CLI',
    'Install the official Supabase CLI for local database development, migrations, and pgTAP testing.',
    'supabase --version',
    false,
    70,
    true
  ),
  (
    null,
    'verify-environment',
    'verification',
    'Clone Sample Repository & Execute Build',
    'Clone a sample Next.js / TypeScript repository, run npm install, and verify zero build warnings.',
    'npm install && npm run build',
    true,
    80,
    true
  )
on conflict do nothing;

-- Command RPC: Create an onboarding step (global or cohort-scoped)
create or replace function public.create_onboarding_step(
  p_cohort_id uuid,
  p_title text,
  p_description text,
  p_category text,
  p_command_snippet text default null,
  p_required boolean default true,
  p_sort_order integer default 100,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_title text;
  v_description text;
  v_category text;
  v_command_snippet text;
  v_slug text;
  v_step public.onboarding_steps;
  v_reason text;
begin
  v_actor := private.require_role(
    array['platform_admin', 'governance', 'curriculum_lead']::public.app_role[],
    p_cohort_id
  );

  if p_cohort_id is not null and not exists (
    select 1 from public.cohorts c where c.id = p_cohort_id
  ) then
    raise exception 'Cohort % not found', p_cohort_id;
  end if;

  v_title := trim(coalesce(p_title, ''));
  if char_length(v_title) < 3 or char_length(v_title) > 160 then
    raise exception 'Step title must be between 3 and 160 characters';
  end if;

  v_description := trim(coalesce(p_description, ''));
  if char_length(v_description) < 5 or char_length(v_description) > 2000 then
    raise exception 'Step description must be between 5 and 2000 characters';
  end if;

  v_category := lower(trim(coalesce(p_category, '')));
  if v_category not in ('environment', 'git', 'runtime', 'verification') then
    raise exception 'Invalid step category: %', p_category;
  end if;

  v_command_snippet := nullif(trim(coalesce(p_command_snippet, '')), '');
  if v_command_snippet is not null and char_length(v_command_snippet) > 1000 then
    raise exception 'Command snippet cannot exceed 1000 characters';
  end if;

  v_slug := regexp_replace(lower(v_title), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug);
  if v_slug = '' then
    v_slug := 'step';
  end if;
  v_slug := substring(v_slug from 1 for 48) || '-' || substring(replace(gen_random_uuid()::text, '-', '') from 1 for 8);

  insert into public.onboarding_steps (
    cohort_id,
    slug,
    category,
    title,
    description,
    command_snippet,
    required,
    sort_order,
    is_active,
    created_by
  )
  values (
    p_cohort_id,
    v_slug,
    v_category,
    v_title,
    v_description,
    v_command_snippet,
    coalesce(p_required, true),
    coalesce(p_sort_order, 100),
    true,
    v_actor
  )
  returning * into v_step;

  v_reason := coalesce(
    nullif(trim(p_reason), ''),
    'Created onboarding step: ' || v_title
  );

  perform private.record_audit(
    'onboarding.step.created',
    'onboarding_steps',
    v_step.id,
    p_cohort_id,
    v_reason,
    null,
    jsonb_build_object(
      'title', v_step.title,
      'category', v_step.category,
      'required', v_step.required,
      'sort_order', v_step.sort_order,
      'cohort_id', v_step.cohort_id
    )
  );

  return jsonb_build_object(
    'success', true,
    'step', to_jsonb(v_step)
  );
end;
$$;

-- Command RPC: Update or archive/restore an onboarding step
create or replace function public.update_onboarding_step(
  p_step_id uuid,
  p_title text,
  p_description text,
  p_category text,
  p_command_snippet text default null,
  p_required boolean default true,
  p_sort_order integer default 100,
  p_is_active boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_existing public.onboarding_steps;
  v_updated public.onboarding_steps;
  v_title text;
  v_description text;
  v_category text;
  v_command_snippet text;
  v_reason text;
begin
  select * into v_existing
  from public.onboarding_steps
  where id = p_step_id
  for update;

  if v_existing.id is null then
    raise exception 'Onboarding step % not found', p_step_id;
  end if;

  v_actor := private.require_role(
    array['platform_admin', 'governance', 'curriculum_lead']::public.app_role[],
    v_existing.cohort_id
  );

  v_title := trim(coalesce(p_title, ''));
  if char_length(v_title) < 3 or char_length(v_title) > 160 then
    raise exception 'Step title must be between 3 and 160 characters';
  end if;

  v_description := trim(coalesce(p_description, ''));
  if char_length(v_description) < 5 or char_length(v_description) > 2000 then
    raise exception 'Step description must be between 5 and 2000 characters';
  end if;

  v_category := lower(trim(coalesce(p_category, '')));
  if v_category not in ('environment', 'git', 'runtime', 'verification') then
    raise exception 'Invalid step category: %', p_category;
  end if;

  v_command_snippet := nullif(trim(coalesce(p_command_snippet, '')), '');
  if v_command_snippet is not null and char_length(v_command_snippet) > 1000 then
    raise exception 'Command snippet cannot exceed 1000 characters';
  end if;

  update public.onboarding_steps
  set title = v_title,
      description = v_description,
      category = v_category,
      command_snippet = v_command_snippet,
      required = coalesce(p_required, true),
      sort_order = coalesce(p_sort_order, 100),
      is_active = coalesce(p_is_active, true),
      updated_at = now()
  where id = p_step_id
  returning * into v_updated;

  v_reason := coalesce(
    nullif(trim(p_reason), ''),
    'Updated onboarding step: ' || v_title
  );

  perform private.record_audit(
    'onboarding.step.updated',
    'onboarding_steps',
    v_updated.id,
    v_updated.cohort_id,
    v_reason,
    jsonb_build_object(
      'title', v_existing.title,
      'category', v_existing.category,
      'required', v_existing.required,
      'sort_order', v_existing.sort_order,
      'is_active', v_existing.is_active
    ),
    jsonb_build_object(
      'title', v_updated.title,
      'category', v_updated.category,
      'required', v_updated.required,
      'sort_order', v_updated.sort_order,
      'is_active', v_updated.is_active
    )
  );

  return jsonb_build_object(
    'success', true,
    'step', to_jsonb(v_updated)
  );
end;
$$;

-- Command RPC: Student toggles completion of an onboarding step for their own membership
create or replace function public.toggle_onboarding_step_completion(
  p_membership_id uuid,
  p_step_id uuid,
  p_completed boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_membership public.cohort_memberships;
  v_step public.onboarding_steps;
  v_completed_at timestamptz;
begin
  v_actor := auth.uid();
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  select * into v_membership
  from public.cohort_memberships
  where id = p_membership_id;

  if v_membership.id is null then
    raise exception 'Cohort membership % not found', p_membership_id;
  end if;

  if v_membership.user_id <> v_actor then
    raise exception 'You can only update your own onboarding checklist';
  end if;

  if v_membership.status not in ('active', 'paused') then
    raise exception 'Onboarding checklist cannot be updated for membership status %', v_membership.status;
  end if;

  select * into v_step
  from public.onboarding_steps
  where id = p_step_id;

  if v_step.id is null or not v_step.is_active then
    raise exception 'Onboarding step % is not active or not found', p_step_id;
  end if;

  if v_step.cohort_id is not null and v_step.cohort_id <> v_membership.cohort_id then
    raise exception 'Onboarding step does not belong to your cohort';
  end if;

  if coalesce(p_completed, false) then
    insert into public.onboarding_step_completions (
      membership_id,
      step_id,
      completed_at,
      completed_by
    )
    values (
      p_membership_id,
      p_step_id,
      now(),
      v_actor
    )
    on conflict (membership_id, step_id) do update
      set completed_at = excluded.completed_at,
          completed_by = excluded.completed_by
    returning completed_at into v_completed_at;
  else
    delete from public.onboarding_step_completions
    where membership_id = p_membership_id
      and step_id = p_step_id;
    v_completed_at := null;
  end if;

  return jsonb_build_object(
    'success', true,
    'membership_id', p_membership_id,
    'step_id', p_step_id,
    'completed', coalesce(p_completed, false),
    'completed_at', v_completed_at
  );
end;
$$;

revoke execute on function public.create_onboarding_step(uuid, text, text, text, text, boolean, integer, text) from public, anon;
grant execute on function public.create_onboarding_step(uuid, text, text, text, text, boolean, integer, text) to authenticated;

revoke execute on function public.update_onboarding_step(uuid, text, text, text, text, boolean, integer, boolean, text) from public, anon;
grant execute on function public.update_onboarding_step(uuid, text, text, text, text, boolean, integer, boolean, text) to authenticated;

revoke execute on function public.toggle_onboarding_step_completion(uuid, uuid, boolean) from public, anon;
grant execute on function public.toggle_onboarding_step_completion(uuid, uuid, boolean) to authenticated;
