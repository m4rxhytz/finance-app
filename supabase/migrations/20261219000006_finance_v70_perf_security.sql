create index if not exists idx_admin_notifications_created_by
  on public.admin_notifications (created_by);

create or replace function public.verify_cron_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.internal_secrets
    where key = 'fcm_cron_secret'
      and p_secret is not null
      and length(p_secret) >= 32
      and extensions.digest(value, 'sha256') = extensions.digest(p_secret, 'sha256')
  );
$$;

revoke all on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;
