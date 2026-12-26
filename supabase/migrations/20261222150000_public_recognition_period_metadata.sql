-- Public recognition needs period metadata before invoking the leaderboard.
-- Keep actor IDs, policy references and internal periods private.
grant select (id, name, status, audience, starts_at, ends_at)
on public.recognition_periods to anon;

create policy "recognition periods: visitors read published public metadata"
on public.recognition_periods for select to anon
using (status = 'published' and audience = 'public');
