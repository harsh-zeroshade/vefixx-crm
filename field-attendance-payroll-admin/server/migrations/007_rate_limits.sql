-- Durable API rate limiting (works across all Vercel serverless instances).
create table if not exists public.api_rate_limits (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

alter table public.api_rate_limits enable row level security;

create or replace function public.check_rate_limit(p_key text, p_window_seconds integer, p_max integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_reset timestamptz;
  v_now timestamptz := now();
begin
  insert into public.api_rate_limits(key, count, reset_at)
  values (p_key, 1, v_now + make_interval(secs => greatest(1, p_window_seconds)))
  on conflict (key) do update
    set count = case when api_rate_limits.reset_at <= v_now then 1 else api_rate_limits.count + 1 end,
        reset_at = case when api_rate_limits.reset_at <= v_now
                        then v_now + make_interval(secs => greatest(1, p_window_seconds))
                        else api_rate_limits.reset_at end
  returning count, reset_at into v_count, v_reset;

  return jsonb_build_object(
    'allowed', v_count <= greatest(1, p_max),
    'count', v_count,
    'retry_after', greatest(1, ceil(extract(epoch from (v_reset - v_now)))::int)
  );
end;
$$;

revoke all on function public.check_rate_limit(text, integer, integer) from public;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;

-- Housekeeping helper: delete expired buckets.
create or replace function public.cleanup_api_rate_limits()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.api_rate_limits where reset_at < now() - interval '1 hour';
$$;
revoke all on function public.cleanup_api_rate_limits() from public;
grant execute on function public.cleanup_api_rate_limits() to service_role;
