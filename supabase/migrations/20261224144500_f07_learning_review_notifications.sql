-- F07/F27: Notify learners in-app when a mentor accepts or requests changes
-- on their learning mission submission.

create or replace function private.apply_learning_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.learning_submission_versions;
  v_submission public.learning_submissions;
  v_member_user uuid;
  v_cohort_id uuid;
  v_mission_title text;
  v_notif_id uuid;
  v_recip_id uuid;
  v_title text;
  v_preview text;
begin
  select * into v_version from public.learning_submission_versions where id = new.submission_version_id;
  select * into v_submission from public.learning_submissions where id = v_version.submission_id for update;
  select user_id, cohort_id into v_member_user, v_cohort_id
  from public.cohort_memberships
  where id = v_submission.membership_id;

  if v_member_user = new.reviewer_id then
    raise exception 'Learners cannot review their own evidence';
  end if;

  if new.reviewer_id <> (select auth.uid()) or not private.can_supervise_membership(v_submission.membership_id) then
    raise exception 'Only an assigned mentor or lead can review this submission' using errcode = '42501';
  end if;

  if v_version.status <> 'submitted'
     or v_submission.status <> 'submitted'
     or v_submission.current_version_number <> v_version.version_number then
    raise exception 'Stale review: version % is not the current submitted version', v_version.version_number;
  end if;

  update public.learning_submissions
  set status = new.decision::text::public.learning_submission_status,
      accepted_at = case when new.decision = 'accepted' then now() end
  where id = v_submission.id;

  select mv.title into v_mission_title
  from public.missions m
  join public.mission_versions mv on mv.mission_id = m.id
  where m.id = v_submission.mission_id
  order by mv.version_number desc
  limit 1;

  if new.decision = 'accepted' then
    v_title := 'Mission Evidence Accepted';
    v_preview := coalesce(v_mission_title, 'Your mission submission') || ' (v' || v_version.version_number || ') was accepted by your mentor.';
  else
    v_title := 'Mission Changes Requested';
    v_preview := coalesce(v_mission_title, 'Your mission submission') || ' (v' || v_version.version_number || ') needs updates. Check mentor feedback.';
  end if;

  begin
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      'learning.review.' || new.id::text,
      'learning',
      v_title,
      v_preview,
      new.feedback,
      'standard',
      '/app/missions/' || v_submission.mission_id::text,
      false,
      'learning_reviews',
      new.id,
      v_cohort_id
    )
    on conflict (event_key) do nothing
    returning id into v_notif_id;

    if v_notif_id is not null and v_member_user is not null then
      insert into public.notification_recipients (notification_id, user_id)
      values (v_notif_id, v_member_user)
      on conflict (notification_id, user_id) do nothing
      returning id into v_recip_id;

      if v_recip_id is not null then
        insert into public.notification_deliveries (recipient_id, channel, status)
        values (v_recip_id, 'in_app', 'pending')
        on conflict (recipient_id, channel) do nothing;
      end if;
    end if;
  exception
    when others then
      null;
  end;

  return new;
end;
$$;
