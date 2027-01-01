-- Migration: 20261226140000_fix_f33_roster_batch_and_qa_wallet_enum.sql
-- 1) F33: Populate allowed_students.batch and allowed_students.full_name automatically
--    when omitted by execute_import_job (which inserts email, academic_year, cohort_id).
-- 2) F17: Ensure vc_transaction_kind includes 'qa_adjustment' in versioned migrations.

do $$
begin
  if not exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'vc_transaction_kind'
      and e.enumlabel = 'qa_adjustment'
  ) then
    alter type public.vc_transaction_kind add value 'qa_adjustment';
  end if;
end;
$$;

create or replace function private.populate_allowed_students_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cohort_code text;
begin
  if new.batch is null or btrim(new.batch) = '' then
    if new.cohort_id is not null then
      select code into v_cohort_code
      from public.cohorts
      where id = new.cohort_id;
    end if;
    new.batch := coalesce(
      nullif(btrim(v_cohort_code), ''),
      'AY-' || coalesce(new.academic_year::text, '1')
    );
  end if;

  if new.full_name is null or btrim(new.full_name) = '' then
    new.full_name := coalesce(
      nullif(
        btrim(initcap(regexp_replace(split_part(coalesce(new.email::text, ''), '@', 1), '[._-]+', ' ', 'g'))),
        ''
      ),
      'Cohort Student'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists allowed_students_populate_defaults on public.allowed_students;
create trigger allowed_students_populate_defaults
before insert on public.allowed_students
for each row execute function private.populate_allowed_students_defaults();
