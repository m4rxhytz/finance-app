create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  body text not null check (char_length(trim(body)) between 1 and 500),
  kind text not null default 'general' check (kind in ('general', 'update', 'alert')),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_notifications_active_created
  on public.admin_notifications (active, created_at desc);

alter table public.admin_notifications enable row level security;
alter table public.admin_notifications force row level security;

create policy admin_notifications_read_anon
  on public.admin_notifications for select to anon
  using (active = true);

create policy admin_notifications_read_auth
  on public.admin_notifications for select to authenticated
  using (active = true or (select private.is_admin()));

create policy admin_notifications_insert_admin
  on public.admin_notifications for insert to authenticated
  with check ((select private.is_admin()));

create policy admin_notifications_update_admin
  on public.admin_notifications for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy admin_notifications_delete_admin
  on public.admin_notifications for delete to authenticated
  using ((select private.is_admin()));

grant select on public.admin_notifications to anon, authenticated;
grant insert, update, delete on public.admin_notifications to authenticated;
