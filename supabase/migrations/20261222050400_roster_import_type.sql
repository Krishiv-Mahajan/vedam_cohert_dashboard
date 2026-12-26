-- Admissions roster rows use the existing reviewed programme import pipeline.
alter type public.import_type add value if not exists 'admissions_roster';
