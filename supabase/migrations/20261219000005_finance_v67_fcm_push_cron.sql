-- Parameterized template of the live pg_cron + pg_net FCM push schedule.
-- Set the target Supabase URL via database setting `app.settings.supabase_url`
-- before applying to any new environment (no project URLs or secrets committed).

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

create table if not exists private.internal_secrets (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

alter table private.internal_secrets enable row level security;
alter table private.internal_secrets force row level security;

insert into private.internal_secrets (key, value)
values ('fcm_cron_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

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
      and length(p_secret) > 0
      and value = p_secret
  );
$$;

revoke all on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;

create or replace function private.trigger_fcm_rates_push()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_url text := current_setting('app.settings.supabase_url', true);
begin
  select value into v_secret
  from private.internal_secrets
  where key = 'fcm_cron_secret';

  if v_secret is null or v_secret = '' or v_url is null or v_url = '' then
    return;
  end if;

  perform net.http_post(
    url := v_url || '/functions/v1/send-fcm-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_secret
    ),
    body := '{"type":"rates"}'::jsonb
  );
end;
$$;

revoke all on function private.trigger_fcm_rates_push() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'finance_fcm_rates_6h') then
    perform cron.unschedule('finance_fcm_rates_6h');
  end if;
end $$;

select cron.schedule(
  'finance_fcm_rates_6h',
  '0 */6 * * *',
  $$select private.trigger_fcm_rates_push();$$
);
