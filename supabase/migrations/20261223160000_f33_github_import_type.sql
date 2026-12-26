-- The GitHub import type, added on its own.
--
-- A new enum value cannot be used in the transaction that adds it, so this is a
-- separate migration from the command and the policies that reference it.

alter type public.import_type add value if not exists 'github_repositories';
