create table public.site_checks (
  run text primary key, ts timestamptz not null default now(),
  online boolean not null, ms int not null, samples jsonb not null
);
alter table public.site_checks enable row level security;
revoke all on public.site_checks from public, anon, authenticated;
grant insert on public.site_checks to service_role;
create index site_checks_ts on public.site_checks(ts desc);

create function public.site_health_admin() returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'America/Los_Angeles')::date;
begin
 if not exists(select 1 from private.ai_admins where id=auth.uid()) then return null; end if;
 return jsonb_build_object(
 'latest',(select to_jsonb(r) from (select ts,online,ms from public.site_checks order by ts desc limit 1) r),
 'batch',(select to_jsonb(r) from (select ts,samples from public.site_checks where samples<>'[]' order by ts desc limit 1) r),
 'days',(select jsonb_agg(to_jsonb(d) order by day) from (
 select day,a.*,b.* from (select today-i as day from generate_series(0,6) i) dates
 cross join lateral (
 select count(*) filter(where state='error') errors,count(*) filter(where state in ('ok','error')) total,
 coalesce(sum(input_tokens),0) inputs,coalesce(sum(output_tokens),0) outputs
 from private.ai_calls where ts>=day::timestamp at time zone 'America/Los_Angeles'
 and ts<(day+1)::timestamp at time zone 'America/Los_Angeles') a
 cross join lateral (
 select percentile_cont(0.5) within group(order by (s->>'ms')::int) filter(where s->>'kind'='new') lookup,
 percentile_cont(0.5) within group(order by (s->>'ms')::int) filter(where s->>'kind'='grammar') grammar
 from public.site_checks cross join lateral jsonb_array_elements(samples) s
 where ts>=day::timestamp at time zone 'America/Los_Angeles'
 and ts<(day+1)::timestamp at time zone 'America/Los_Angeles' and s->>'ok'='true') b
 ) d));
end $$;
revoke all on function public.site_health_admin() from public,anon;
grant execute on function public.site_health_admin() to authenticated;
