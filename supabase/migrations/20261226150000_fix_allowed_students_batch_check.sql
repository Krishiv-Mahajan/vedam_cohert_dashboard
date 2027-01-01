-- Migration: 20261226150000_fix_allowed_students_batch_check.sql
-- F33: Populate allowed_students.batch using the valid FY/SY/TY/LY codes
-- required by allowed_students_batch_check and allowed_students_batch_year_check.

create or replace function private.populate_allowed_students_defaults()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.batch is null or btrim(new.batch) = '' then
    new.batch := case new.academic_year
      when 1 then 'FY'
      when 2 then 'SY'
      when 3 then 'TY'
      when 4 then 'LY'
      else 'FY'
    end;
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
