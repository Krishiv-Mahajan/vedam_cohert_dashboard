-- Storage buckets and object policies. Paths start with the id that scopes
-- access: avatars/<user_id>/..., learning-evidence/<user_id>/...,
-- content-attachments/<content_item_id>/..., support-attachments/<case_id>/...

insert into storage.buckets (id, name, public) values
  ('avatars', 'avatars', true),
  ('learning-evidence', 'learning-evidence', false),
  ('content-attachments', 'content-attachments', false),
  ('support-attachments', 'support-attachments', false)
on conflict (id) do nothing;

create function private.can_supervise_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cohort_memberships m
    where m.user_id = p_user_id and private.can_supervise_membership(m.id)
  );
$$;

create function private.path_uuid(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return (storage.foldername(p_name))[1]::uuid;
exception when others then
  return null;
end;
$$;

grant execute on function private.path_uuid(text) to anon;

-- Avatars: public read, owners write their own folder.
create policy "avatars: owners upload"
on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and private.path_uuid(name) = (select auth.uid()));

create policy "avatars: owners update"
on storage.objects for update to authenticated
using (bucket_id = 'avatars' and private.path_uuid(name) = (select auth.uid()))
with check (bucket_id = 'avatars' and private.path_uuid(name) = (select auth.uid()));

create policy "avatars: owners delete"
on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and private.path_uuid(name) = (select auth.uid()));

-- Learning evidence: owners and their supervisors only. Never public.
create policy "learning evidence: owners upload"
on storage.objects for insert to authenticated
with check (bucket_id = 'learning-evidence' and private.path_uuid(name) = (select auth.uid()));

create policy "learning evidence: owners and supervisors read"
on storage.objects for select to authenticated
using (
  bucket_id = 'learning-evidence'
  and (private.path_uuid(name) = (select auth.uid()) or private.can_supervise_user(private.path_uuid(name)))
);

-- Content attachments follow the visibility of their content item.
create policy "content attachments: readers of the content item"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'content-attachments'
  and exists (select 1 from public.content_items c where c.id = private.path_uuid(name))
);

create policy "content attachments: content managers upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'content-attachments'
  and exists (
    select 1 from public.content_items c
    where c.id = private.path_uuid(name)
      and (c.owner_id = (select auth.uid()) or private.can_publish_content(c.id))
  )
);

-- Support attachments follow case content access.
create policy "support attachments: case content readers"
on storage.objects for select to authenticated
using (bucket_id = 'support-attachments' and private.can_read_case_content(private.path_uuid(name)));

create policy "support attachments: requesters and assignees upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'support-attachments'
  and (private.is_case_requester(private.path_uuid(name)) or private.is_case_assignee(private.path_uuid(name)))
);

grant execute on all functions in schema private to authenticated, service_role;
