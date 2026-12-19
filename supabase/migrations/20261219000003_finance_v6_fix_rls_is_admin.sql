grant usage on schema private to authenticated;
grant execute on function private.is_admin() to authenticated;

drop policy if exists app_releases_read on public.app_releases;
drop policy if exists app_releases_read_anon on public.app_releases;
drop policy if exists app_releases_read_auth on public.app_releases;

create policy app_releases_read_anon on public.app_releases
  for select to anon
  using (is_active = true);

create policy app_releases_read_auth on public.app_releases
  for select to authenticated
  using (is_active = true or (select private.is_admin()));

drop policy if exists admin_announcements_read on public.admin_announcements;
drop policy if exists admin_announcements_read_anon on public.admin_announcements;
drop policy if exists admin_announcements_read_auth on public.admin_announcements;

create policy admin_announcements_read_anon on public.admin_announcements
  for select to anon
  using (active = true and (expires_at is null or expires_at > now()));

create policy admin_announcements_read_auth on public.admin_announcements
  for select to authenticated
  using (
    (active = true and (expires_at is null or expires_at > now()))
    or (select private.is_admin())
  );
