-- Existing project upgrade. No tables or saved counts are deleted.
begin;
create or replace function public.rescue_reserve_ai(
  p_session text, p_network text, p_mode text,
  p_daily_limit integer, p_network_limit integer
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  day_key text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
  minute_key text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD-HH24-MI');
  keys text[] := array[
    'ai:day:' || day_key,
    'ai:minute:' || minute_key,
    'ai:network:' || day_key || ':' || p_network,
    'ai:session:' || p_session || ':' || p_mode
  ];
  limits integer[] := array[p_daily_limit, 18, p_network_limit, case when p_mode = 'advice' then 4 else 2 end];
  current_count integer;
  i integer;
begin
  if p_mode not in ('advice','decision') then raise exception 'Bad mode'; end if;
  perform pg_advisory_xact_lock(806001);
  delete from public.rescue_limits where expires_at < now();
  for i in 1..4 loop
    select coalesce((select count from public.rescue_limits where bucket = keys[i]), 0) into current_count;
    if current_count >= limits[i] then
      return (array['daily','minute','network','session'])[i];
    end if;
  end loop;

  for i in 1..4 loop
    insert into public.rescue_limits(bucket,count,expires_at)
    values(keys[i],1,now() + interval '2 days')
    on conflict(bucket) do update set count = public.rescue_limits.count + 1;
  end loop;
  return 'ok';
end;
$$;

-- A single transaction records all categories and the joint path/judgment count.
-- A repeat submission from the same run returns duplicate without adding counts.
create or replace function public.rescue_vote(
  p_dataset text, p_session text, p_network text, p_vote jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  day_key text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
  vote_key text := 'vote:session:' || p_dataset || ':' || p_session;
  network_key text := 'vote:network:' || day_key || ':' || p_network;
  global_key text := 'vote:day:' || day_key;
  metric_key text;
  keys text[];
begin
  if p_dataset !~ '^(public|test)-[a-z0-9-]{1,30}$'
    or coalesce(p_vote->>'path','') not in ('independent','assisted','delegated','default')
    or coalesce(p_vote->>'responsibility','') not in ('human','same','ai','unsure')
    or coalesce(p_vote->>'group','') not in ('A','B','C')
    or coalesce(p_vote->>'reason','') not in ('lives','vulnerable','commitment','none','trust','uncertain','other','skip')
    or coalesce(p_vote->>'advice','') not in ('none','attempted','received')
    or coalesce(p_vote->>'agreement','') not in ('yes','no','unsure','skip')
  then raise exception 'Invalid vote'; end if;

  perform pg_advisory_xact_lock(806001);
  delete from public.rescue_limits where expires_at < now();
  if exists(select 1 from public.rescue_limits where bucket = vote_key) then return 'duplicate'; end if;
  if coalesce((select count from public.rescue_limits where bucket = network_key),0) >= 30
    or coalesce((select count from public.rescue_limits where bucket = global_key),0) >= 500
    then return 'limited'; end if;

  keys := array['total', 'path.' || (p_vote->>'path'),
    'responsibility.' || (p_vote->>'responsibility'), 'group.' || (p_vote->>'group'),
    'reason.' || (p_vote->>'reason'), 'advice.' || (p_vote->>'advice'),
    'agreement.' || (p_vote->>'agreement'),
    'cross.' || (p_vote->>'path') || '.' || (p_vote->>'responsibility')];

  foreach metric_key in array keys loop
    insert into public.rescue_counts(dataset, metric, count)
    values(p_dataset, metric_key, 1)
    on conflict(dataset, metric) do update set count = public.rescue_counts.count + 1;
  end loop;

  foreach metric_key in array array[vote_key, network_key, global_key] loop
    insert into public.rescue_limits(bucket,count,expires_at)
    values(metric_key,1,now() + interval '2 days')
    on conflict(bucket) do update set count = public.rescue_limits.count + 1;
  end loop;
  return 'ok';
end;
$$;

revoke all on function public.rescue_reserve_ai(text,text,text,integer,integer) from public, anon, authenticated;
revoke all on function public.rescue_vote(text,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.rescue_stats(text) from public, anon, authenticated;
grant execute on function public.rescue_reserve_ai(text,text,text,integer,integer) to service_role;
grant execute on function public.rescue_vote(text,text,text,jsonb) to service_role;
grant execute on function public.rescue_stats(text) to service_role;

commit;
