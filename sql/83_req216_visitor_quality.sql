-- REQ-216 · parallel, read-only visitor groups. Run after SQL 82.
-- Undo: drop function public.analytics_visitor_quality(timestamptz,timestamptz,timestamptz,text,uuid,text);
-- This does not change or remove any existing event, reader, grant or field.
begin;
set local lock_timeout = '5s';

do $check$
begin
  perform 'public.analytics_overview_channels(timestamptz,timestamptz,text,text,uuid,text)'::regprocedure;
  perform id, raw_app_meta_data, deleted_at, is_anonymous, banned_until from auth.users limit 0;
  perform ts, page, event, uid, vid, props from public.analytics_events limit 0;
end $check$;

create or replace function public.analytics_visitor_quality(
  p_start timestamptz,
  p_end timestamptz,
  p_trial_start timestamptz,
  p_page text default 'all',
  p_exclude_uid uuid default null,
  p_current_vid text default null
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  first_at timestamptz := greatest(p_start,p_trial_start);
  last_at timestamptz := least(p_end,p_trial_start + interval '168 hours',statement_timestamp());
begin
  if p_page is null or p_page !~ '^(all|index|decor|data|index:[a-z-]+)$' or
     p_trial_start is null or not isfinite(p_trial_start) or
     p_start is null or p_end is null or p_end <= p_start or p_end - p_start > interval '92 days' then
    raise exception '访问观察区间或页面筛选无效';
  end if;
  if first_at >= last_at then return null; end if;
  return (
    with admins as (
      select p_exclude_uid as id where p_exclude_uid is not null
      union
      select u.id from auth.users u
      where p_exclude_uid is not null and u.raw_app_meta_data->>'role'='superadmin'
        and u.deleted_at is null and u.is_anonymous is not true
        and (u.banned_until is null or u.banned_until<=statement_timestamp())
    ), browser_users as (
      -- Same exclusion policy as SQL 74/82, including shared browsers.
      select vid,uid from public.analytics_events
      where p_exclude_uid is not null and uid is not null and nullif(vid,'') is not null
      union all
      select p_current_vid,p_exclude_uid
      where p_exclude_uid is not null and nullif(p_current_vid,'') is not null
    ), admin_browsers as (
      select b.vid from browser_users b left join admins a on a.id=b.uid
      group by b.vid having count(distinct b.uid)=1 and bool_and(a.id is not null)
    ), eligible as (
      select (e.ts at time zone 'Asia/Shanghai')::date as day,
        e.vid, e.page = 'index:home' as home,
        (p_page='all' or (p_page='index' and e.page like 'index:%') or p_page=e.page) as selected,
        case e.event when 'visit_action' then 3 when 'visit_read' then 2 else 1 end as score
      from public.analytics_events e
      where e.ts>=first_at and e.ts<last_at
        and e.event in ('visit_foreground','visit_read','visit_action')
        and nullif(e.vid,'') is not null
        and e.page like 'index:%' and e.page not in ('index:test','index:analytics','index:site-admin','index:resources','index:login')
        and e.page !~ '^index:([a-z-]+-)?preview(-|$)' and e.page !~ '-admin$'
        and coalesce(e.props->>'preview','')<>'true'
        and coalesce(e.props->>'test','') not in ('t54','t55','true')
        and not exists (select 1 from admins a where a.id=e.uid)
        and (e.uid is not null or not exists (select 1 from admin_browsers b where b.vid=e.vid))
    ), people as (
      -- The same browser may occur on several days, but just once in the range.
      -- Check home-only against ALL pages, even when filtering by home.
      select day, vid, max(score) filter (where selected) as strongest, bool_and(home) as home_only
      from eligible group by grouping sets ((day,vid),(vid))
      having bool_or(selected)
    ), calendar as (
      select null::date as day
      union all
      select d::date from generate_series(
        date_trunc('day',first_at at time zone 'Asia/Shanghai'),
        date_trunc('day',(last_at - interval '1 microsecond') at time zone 'Asia/Shanghai'),interval '1 day') d
    ), totals as (
      select c.day, count(p.vid) as visitors,
        count(*) filter (where strongest=3) as acted,
        count(*) filter (where strongest=2) as lingered,
        count(*) filter (where strongest=1) as opened,
        count(*) filter (where home_only) as home_only
      from calendar c left join people p on c.day is not distinct from p.day group by c.day
    )
    select jsonb_build_object('from',first_at,'until',last_at,
      'total',(select to_jsonb(t)-'day' from totals t where t.day is null),
      'days',(select jsonb_agg(to_jsonb(t) order by t.day) from totals t where t.day is not null))
  );
end;
$$;
revoke all on function public.analytics_visitor_quality(timestamptz,timestamptz,timestamptz,text,uuid,text) from public, anon, authenticated;
grant execute on function public.analytics_visitor_quality(timestamptz,timestamptz,timestamptz,text,uuid,text) to service_role;
commit;
