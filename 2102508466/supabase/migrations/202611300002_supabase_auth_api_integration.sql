-- Additive compatibility migration for the original NutriMate schema.
-- It is safe to run after migration 001 whether or not that file was previously applied.

alter table public.meal_plans add column if not exists profile jsonb;
alter table public.meal_plans add column if not exists request_payload jsonb;
alter table public.shopping_lists add column if not exists title text not null default 'Shopping list';

-- Keep only a digest of the signing secret in the webhook table.
alter table public.webhook_configurations add column if not exists signing_secret_hash text;
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='webhook_configurations' and column_name='signing_secret'
  ) then
    execute $q$update public.webhook_configurations
      set signing_secret_hash=encode(digest(coalesce(signing_secret,''),'sha256'),'hex')
      where signing_secret_hash is null$q$;
    execute 'alter table public.webhook_configurations drop column signing_secret';
  end if;
end $$;
update public.webhook_configurations set signing_secret_hash=encode(digest(gen_random_uuid()::text,'sha256'),'hex') where signing_secret_hash is null;
alter table public.webhook_configurations alter column signing_secret_hash set not null;

-- API functions use the service role only for atomic counters and webhook dispatch.
-- Browser/user-scoped CRUD uses the user's Auth JWT and the RLS policies from migration 001.
grant all on all tables in schema public to service_role;
revoke all on public.app_kv, public.rate_limit_counters from anon, authenticated;
