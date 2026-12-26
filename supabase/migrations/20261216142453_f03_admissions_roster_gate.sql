-- Admissions roster data is loaded separately through the authorized command.
create table public.allowed_students (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique
    check (char_length(email) between 1 and 320 and trim(email::text) = email::text),
  academic_year smallint not null check (academic_year between 1 and 4),
  cohort_id uuid references public.cohorts (id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger allowed_students_set_updated_at
before update on public.allowed_students
for each row execute function private.set_updated_at();

create trigger allowed_students_forbid_delete
before delete on public.allowed_students
for each row execute function private.forbid_delete();

alter table public.allowed_students enable row level security;
revoke all on public.allowed_students from public, anon, authenticated;
grant select on public.allowed_students to authenticated;

create policy "allowed students: applicants read own active entry"
on public.allowed_students for select to authenticated
using (is_active and email = (select auth.jwt() ->> 'email')::extensions.citext);

create policy "allowed students: global roster administrators read"
on public.allowed_students for select to authenticated
using ((select private.has_role(array['governance', 'platform_admin']::public.app_role[])));

create function public.upsert_allowed_student(
  p_email text,
  p_academic_year smallint,
  p_cohort_id uuid default null,
  p_is_active boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if (select auth.uid()) is null
     or not private.has_role(array['governance', 'platform_admin']::public.app_role[]) then
    raise exception 'Global roster administrator required' using errcode = '42501';
  end if;

  insert into public.allowed_students (email, academic_year, cohort_id, is_active)
  values (lower(trim(p_email))::extensions.citext, p_academic_year, p_cohort_id, p_is_active)
  on conflict (email) do update set
    academic_year = excluded.academic_year,
    cohort_id = excluded.cohort_id,
    is_active = excluded.is_active
  returning id into v_id;

  perform private.record_audit(
    'allowed_student.upserted', 'allowed_students', v_id, p_cohort_id,
    null, null, jsonb_build_object('academic_year', p_academic_year, 'is_active', p_is_active)
  );
  return v_id;
end;
$$;

revoke execute on function public.upsert_allowed_student(text, smallint, uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.upsert_allowed_student(text, smallint, uuid, boolean)
  to authenticated;

create policy "applications: creation requires active roster match"
on public.applications as restrictive for insert to authenticated
with check (
  exists (
    select 1
    from public.allowed_students roster
    where roster.is_active
      and roster.email = (select auth.jwt() ->> 'email')::extensions.citext
      and roster.academic_year = applications.academic_year
      and (roster.cohort_id is null or roster.cohort_id = applications.cohort_id)
  )
);

create policy "applications: applicant edits require active roster match"
on public.applications as restrictive for update to authenticated
with check (
  status = 'withdrawn'
  or exists (
    select 1
    from public.allowed_students roster
    where roster.is_active
      and roster.email = (select auth.jwt() ->> 'email')::extensions.citext
      and roster.academic_year = applications.academic_year
      and (roster.cohort_id is null or roster.cohort_id = applications.cohort_id)
  )
);
