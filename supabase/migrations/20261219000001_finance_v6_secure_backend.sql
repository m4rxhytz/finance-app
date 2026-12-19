create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.admin_emails (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table private.admin_emails enable row level security;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (
    coalesce((select auth.jwt() -> 'app_metadata' ->> 'role'), '') = 'admin'
    or exists (
      select 1
      from auth.users u
      join private.admin_emails ae on lower(ae.email) = lower(u.email)
      where u.id = (select auth.uid())
        and u.email_confirmed_at is not null
    )
  );
$$;
revoke execute on function private.is_admin() from public, anon, authenticated;

create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Finance',
  app_version text not null default '6.0',
  platform text not null default 'android',
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_profiles_version_idx on public.user_profiles (app_version);
create index if not exists user_profiles_seen_idx on public.user_profiles (last_seen_at desc);

alter table public.user_profiles enable row level security;
alter table public.user_profiles force row level security;

create policy user_profiles_select_own on public.user_profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy user_profiles_insert_own on public.user_profiles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy user_profiles_update_own on public.user_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy user_profiles_delete_own on public.user_profiles
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.app_releases (
  id uuid primary key default gen_random_uuid(),
  version text unique not null,
  title text not null,
  notes text not null default '',
  apk_url text not null check (apk_url ~ '^https://'),
  apk_name text not null,
  apk_size_bytes bigint not null default 0 check (apk_size_bytes >= 0),
  is_mandatory boolean not null default false,
  is_active boolean not null default true,
  published_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists app_releases_active_pub_idx on public.app_releases (is_active, published_at desc);

alter table public.app_releases enable row level security;
alter table public.app_releases force row level security;

create policy app_releases_read on public.app_releases
  for select to anon, authenticated
  using (is_active = true or (select private.is_admin()));

create policy app_releases_insert_admin on public.app_releases
  for insert to authenticated
  with check ((select private.is_admin()));

create policy app_releases_update_admin on public.app_releases
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy app_releases_delete_admin on public.app_releases
  for delete to authenticated
  using ((select private.is_admin()));

create table if not exists public.admin_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  kind text not null default 'info' check (kind in ('info', 'update', 'warning')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists admin_announcements_active_idx on public.admin_announcements (active, created_at desc);

alter table public.admin_announcements enable row level security;
alter table public.admin_announcements force row level security;

create policy admin_announcements_read on public.admin_announcements
  for select to anon, authenticated
  using (
    (active = true and (expires_at is null or expires_at > now()))
    or (select private.is_admin())
  );

create policy admin_announcements_insert_admin on public.admin_announcements
  for insert to authenticated
  with check ((select private.is_admin()));

create policy admin_announcements_update_admin on public.admin_announcements
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy admin_announcements_delete_admin on public.admin_announcements
  for delete to authenticated
  using ((select private.is_admin()));

create table if not exists public.encrypted_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version int not null default 5,
  crypto_version int not null default 1,
  kdf_iterations int not null default 250000 check (kdf_iterations between 100000 and 1000000),
  salt_b64 text not null,
  iv_b64 text not null,
  ciphertext_b64 text not null check (char_length(ciphertext_b64) <= 8000000),
  checksum_sha256 text not null check (char_length(checksum_sha256) = 64),
  app_version text not null default '6.0',
  updated_at timestamptz not null default now()
);

alter table public.encrypted_backups enable row level security;
alter table public.encrypted_backups force row level security;

create policy encrypted_backups_select_own on public.encrypted_backups
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy encrypted_backups_insert_own on public.encrypted_backups
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy encrypted_backups_update_own on public.encrypted_backups
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy encrypted_backups_delete_own on public.encrypted_backups
  for delete to authenticated
  using ((select auth.uid()) = user_id);

grant usage on schema public to anon, authenticated;
grant select on public.app_releases, public.admin_announcements to anon;
grant select, insert, update, delete on public.user_profiles, public.encrypted_backups to authenticated;
grant select, insert, update, delete on public.app_releases, public.admin_announcements to authenticated;

create or replace function public.check_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin();
$$;
revoke execute on function public.check_is_admin() from public, anon;
grant execute on function public.check_is_admin() to authenticated;

create or replace function public.admin_get_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not private.is_admin() then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'total_users', (select count(*) from public.user_profiles),
    'active_last_7d', (select count(*) from public.user_profiles where last_seen_at >= now() - interval '7 days'),
    'total_encrypted_backups', (select count(*) from public.encrypted_backups),
    'version_breakdown', coalesce(
      (select jsonb_agg(jsonb_build_object('version', v.app_version, 'count', v.cnt) order by v.cnt desc)
       from (select app_version, count(*)::int as cnt from public.user_profiles group by app_version) v),
      '[]'::jsonb
    ),
    'recent_users', coalesce(
      (select jsonb_agg(jsonb_build_object(
        'display_name', r.display_name,
        'app_version', r.app_version,
        'platform', r.platform,
        'last_seen_at', r.last_seen_at
      )) from (
        select display_name, app_version, platform, last_seen_at
        from public.user_profiles
        order by last_seen_at desc
        limit 20
      ) r),
      '[]'::jsonb
    )
  ) into result;

  return result;
end;
$$;
revoke execute on function public.admin_get_dashboard_stats() from public, anon;
grant execute on function public.admin_get_dashboard_stats() to authenticated;
