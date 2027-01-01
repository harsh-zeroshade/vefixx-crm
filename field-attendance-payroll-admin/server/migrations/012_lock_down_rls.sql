-- 012_lock_down_rls.sql
-- SECURITY: the Supabase public "anon" key must never read or write app data.
-- The web and mobile apps only talk to the /api serverless routes, which use
-- the service-role key on the server. That key bypasses RLS, so the app keeps
-- working while anon/authenticated get zero access.
--
-- Run this in the Supabase SQL editor (or with psql) for the production project.
-- It is safe to run more than once.

do $$
declare
  r record;
begin
  -- 1) Turn on Row Level Security for every table in the public schema.
  --    No policies are created, so anon/authenticated can read no rows.
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('alter table public.%I enable row level security', r.relname);
  end loop;

  -- 2) Remove table, sequence and function privileges from the public API roles.
  for r in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('revoke all on table public.%I from anon, authenticated', r.tablename);
  end loop;

  for r in
    select sequencename from pg_sequences where schemaname = 'public'
  loop
    execute format('revoke all on sequence public.%I from anon, authenticated', r.sequencename);
  end loop;

  for r in
    select p.proname, pg_get_function_identity_arguments(p.oid) as args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke all on function public.%I(%s) from anon, authenticated', r.proname, r.args);
  end loop;
end $$;

revoke usage on schema public from anon, authenticated;
revoke create on schema public from anon, authenticated;

-- 3) Tables and functions created later get no public grants by default.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
