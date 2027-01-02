-- BUG-214 · Run after SQL 74. Replace the shared reader only. No event writes.
-- Rollback: restore the previous analytics_overview_channels definition (SQL 74).
-- SQL 69 and the legacy SQL 74 reader both delegate to this same aggregate.
begin;
set local lock_timeout = '5s';

-- Fail before modifying the RPCs when the live installation lacks a prerequisite.
do $check$
begin
  perform 'public.analytics_overview_registrations(timestamptz,timestamptz,text,text,uuid,text)'::regprocedure;
  perform 'public.analytics_overview_channels(timestamptz,timestamptz,text,text,uuid,text)'::regprocedure;
  perform id, raw_app_meta_data, deleted_at, is_anonymous, banned_until from auth.users limit 0;
end $check$;

create or replace function public.analytics_overview_channels(
  p_start timestamptz,
  p_end timestamptz,
  p_grain text,
  p_page text default 'all',
  p_exclude_uid uuid default null,
  p_current_vid text default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- 参数校验（任一不满足即 raise exception，PostgREST 透 400）
  if p_grain is null or p_grain not in ('hour', 'day', 'week', 'month') then
    raise exception '粒度参数无效（hour/day/week/month）';
  end if;
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception '结束时间必须晚于开始时间';
  end if;
  if p_end - p_start > interval '92 days' then
    raise exception '时间范围不能超过 92 天（90 天保留 + 2 天余量）';
  end if;
  if p_page is null or p_page !~ '^(all|index|decor|data|index:[a-z-]+)$' then
    raise exception '页面筛选参数无效';
  end if;

  -- p_page 过滤语义：'all'=不过滤；'index'=主站整壳（page 形如 index:*）；
  -- 'decor'/'data'=精确匹配；'index:xxx'=精确匹配单子页。范围取 [p_start, p_end)。
  -- 「人」口径（方案单 v1.1）：coalesce(uid::text, vid)。
  return (
    with admins as (
      -- The server supplies the authenticated requester only when exclusion is on.
      select p_exclude_uid as id where p_exclude_uid is not null
      union
      select u.id from auth.users u
      where p_exclude_uid is not null and u.raw_app_meta_data->>'role' = 'superadmin'
        and u.deleted_at is null and u.is_anonymous is not true
        and (u.banned_until is null or u.banned_until <= statement_timestamp())
    ), browser_users as (
      -- All retained sign-ins, including those outside the selected page/date range.
      -- A currently authenticated browser is one more observation, never an override.
      select vid, uid from public.analytics_events
      where p_exclude_uid is not null and uid is not null and nullif(vid,'') is not null
      union all
      select p_current_vid, p_exclude_uid
      where p_exclude_uid is not null and nullif(p_current_vid,'') is not null
    ), admin_browsers as (
      select b.vid from browser_users b left join admins a on a.id=b.uid
      group by b.vid having count(distinct b.uid)=1 and bool_and(a.id is not null)
    ), scoped as (
      select ae.ts, ae.page, ae.event, ae.ref_dom,
             case when ae.event in ('home_banner_visible','home_banner_click') then ae.props end as banner_props,
             case when ae.event='tab_click' then ae.props end as tab_props,
             ae.props->>'utm_source' as tag,
             (ae.page='index:trial' and ae.props->>'entry'='trial_invite') as is_trial_invite,
             (p_exclude_uid is not null and
               (exists (select 1 from admins a where a.id=ae.uid) or
                (ae.uid is null and exists (select 1 from admin_browsers b where b.vid=ae.vid)))) as is_admin,
             -- ref_dom only describes the referring page. Do not infer origin from it.
             -- Use explicit test markers and the earliest confirmed public availability.
             -- Before each launch, also omit that feature's entry events on index:home.
             (ae.page ~ '^index:([a-z-]+-)?preview(-|$)' or ae.page='index:test'
              or ae.event ~ '^preview(_|$)'
              or coalesce(ae.props->>'preview','')='true'
              or coalesce(ae.props->>'test','') in ('t54','t55','true')
              or (ae.ts < timestamptz '2026-12-19 00:20:46+08' -- collection f7837ba
                  and (ae.page='index:collection' or starts_with(ae.event,'collection_')))
              or (ae.ts < timestamptz '2026-12-15 20:13:59+08' -- trading-post 6048440
                  and (ae.page='index:trading-post' or starts_with(ae.event,'shop_')))) as is_preview,
             coalesce(ae.uid::text, ae.vid) as person
      from public.analytics_events ae
      where ae.ts >= p_start and ae.ts < p_end
        and (p_page = 'all'
             or (p_page = 'index' and ae.page like 'index:%')
             or (p_page in ('decor', 'data') and ae.page = p_page)
             or (p_page like 'index:%' and ae.page = p_page))
    ),
    -- A pre-release view belongs only to the first count, even when an admin made it.
    f as (select * from scoped where not is_preview and not is_admin),
    views as (select * from f where event='page_view'),
    -- 趋势序列：东八区分桶 pv/uv；generate_series 造全量桶 left join 补零（折线不断）
    buckets as (
      select generate_series(
        date_trunc(p_grain, p_start at time zone 'Asia/Shanghai'),
        date_trunc(p_grain, (p_end - interval '1 microsecond') at time zone 'Asia/Shanghai'),
        ('1 ' || p_grain)::interval
      ) as bk
    ),
    series_agg as (
      select date_trunc(p_grain, ts at time zone 'Asia/Shanghai') as bk,
             count(*) as pv, count(distinct person) as uv
      from views group by 1
    ),
    series_json as (
      select coalesce(jsonb_agg(jsonb_build_object(
               'bucket', to_char(b.bk, 'YYYY-MM-DD"T"HH24:MI:SS') || '+08:00',
               'pv', coalesce(s.pv, 0),
               'uv', coalesce(s.uv, 0)
             ) order by b.bk), '[]'::jsonb) as j
      from buckets b left join series_agg s on s.bk = b.bk
    ),
    -- 三卡片：范围内总 PV、总 UV（整段 distinct 人）、日均 DAU
    -- （先按东八区日历日分桶求每日 distinct 人——零事件日计 0 参与平均——再取平均四舍五入到整数）
    day_buckets as (
      select generate_series(
        date_trunc('day', p_start at time zone 'Asia/Shanghai'),
        date_trunc('day', (p_end - interval '1 microsecond') at time zone 'Asia/Shanghai'),
        interval '1 day'
      ) as dk
    ),
    day_agg as (
      select date_trunc('day', ts at time zone 'Asia/Shanghai') as dk,
             count(distinct person) as dau
      from views group by 1
    ),
    cards_json as (
      select jsonb_build_object(
        'pv', (select count(*) from views),
        'uv', (select count(distinct person) from views),
        'dau_avg', coalesce((
          select round(avg(coalesce(d.dau, 0)))::int
          from day_buckets db left join day_agg d on d.dk = db.dk
        ), 0)
      ) as j
    ),
    -- BUG-214. The page selector scopes the page where the click occurred.
    -- Only the recorded level + key identify the target. Preserve unknown legacy
    -- clicks as one aggregate, without echoing arbitrary event properties.
    targets as (
      select person, case
        when tab_props->>'level'='1' and tab_props->>'key' in
          ('home','team','personal','house','changelog','lootdrop','rankings') then 1
        when tab_props->>'level'='2' and tab_props->>'key' in
          ('guild-settings','guild-permissions','guild','dashboard','members','attendance','loot',
           'wishlist','reports','data','datacenter','decor','decor-plan','community',
           'personal','characters','privacy','assets','claims') then 2
        else 0 end as lvl, tab_props->>'key' as target
      from f where event='tab_click' and page like 'index:%' and page <> 'index:login'
    ),
    nav_json as (
      select coalesce(jsonb_agg(jsonb_build_object(
               'page', 'index:' || t.dest, 'level', t.lvl,
               'clicks', t.clicks, 'people', t.people
             ) order by t.clicks desc, t.lvl, t.dest), '[]'::jsonb) as j
      from (
        select lvl, case when lvl=0 then 'unknown' else target end as dest,
               count(*) as clicks, count(distinct person) as people
        from targets group by 1,2
      ) t
    ),
    -- 分页面：全部 page 分组（含 decor/data），按 pv 降序
    pages_json as (
      select coalesce(jsonb_agg(jsonb_build_object(
               'page', t.page, 'pv', t.pv, 'uv', t.uv
             ) order by t.pv desc, t.page), '[]'::jsonb) as j
      from (
        select page, count(*) as pv, count(distinct person) as uv
        from views group by page
      ) t
    ),
    -- 来源域 TOP10：ref_dom 为 null 归并「直接访问」，按 pv 降序取前 10
    ref_totals as (
      select coalesce(ref_dom, '直接访问') as rd, count(*) as pv, count(distinct person) as uv
      from views group by 1 order by pv desc, rd limit 10
    ),
    ref_buckets as (
      select t.rd, date_trunc(p_grain, v.ts at time zone 'Asia/Shanghai') as bk,
             count(*) as pv, count(distinct v.person) as uv
      from views v join ref_totals t on t.rd = coalesce(v.ref_dom, '直接访问')
      group by t.rd, bk
    ),
    ref_periods as (
      select rd, jsonb_agg(jsonb_build_object(
        'bucket', to_char(bk, 'YYYY-MM-DD"T"HH24:MI:SS') || '+08:00',
        'pv', pv, 'uv', uv
      ) order by bk) as periods
      from ref_buckets group by rd
    ),
    refs_json as (
      select coalesce(jsonb_agg(jsonb_build_object(
        'ref_dom', t.rd, 'pv', t.pv, 'uv', t.uv, 'periods', p.periods
      ) order by t.pv desc, t.rd), '[]'::jsonb) as j
      from ref_totals t join ref_periods p using (rd)
    ),
    channel_views as (
      select case
        when tag in ('nga','qq','wechat','bilibili') then 'tag_' || tag
        when ref_dom is null or ref_dom = '' then 'unknown'
        when lower(ref_dom) in ('ddctl.com','www.ddctl.com','wow.ddctl.com') then 'internal'
        when lower(ref_dom) in ('localhost','127.0.0.1','[::1]','::1') then 'local'
        when lower(ref_dom) in ('baidu.com','www.baidu.com','m.baidu.com','bing.com','www.bing.com','cn.bing.com','global.bing.com',
                      'so.com','www.so.com','m.so.com','sogou.com','www.sogou.com','m.sogou.com')
          or lower(ref_dom) ~ '^(www\.)?google\.(com|com\.hk|com\.tw|co\.jp|co\.uk|[a-z]{2})$' then 'search'
        when lower(ref_dom) in ('nga.cn','bbs.nga.cn','ngabbs.com','bbs.ngabbs.com','nga.178.com') then 'nga'
        else 'external' end as channel, person
      from views
    ), channel_totals as (
      select channel, count(*) as pv, count(distinct person) as uv
      from channel_views group by channel
    ),
    -- Keep the event-time position (older clients only recorded the stable slot).
    -- Historical names come from the exact revision, including withdrawn campaigns.
    banner_counts as (
      select banner_props->>'campaign' as campaign, banner_props->>'revision' as revision,
             banner_props->>'slot' as slot, banner_props->>'destination' as destination,
             case when banner_props->>'position' in ('1','2','3') then (banner_props->>'position')::int end as position,
             count(*) filter (where event='home_banner_visible') as impressions,
             count(*) filter (where event='home_banner_click') as clicks
      from f where page='index:home' and banner_props is not null
      group by 1,2,3,4,5
    ),
    banner_rows as (
      select v.campaign_id, v.name, v.revision, v.slot, b.destination, b.position, b.impressions, b.clicks
      from banner_counts b join public.portal_campaign_versions v
        on v.campaign_id::text=b.campaign and v.revision::text=b.revision and v.slot::text=b.slot
    ),
    -- 事件 TOP：按次数降序
    events_json as (
      select coalesce(jsonb_agg(jsonb_build_object(
               'event', t.event, 'cnt', t.cnt
             ) order by t.cnt desc, t.event), '[]'::jsonb) as j
      from (
        select event, count(*) as cnt from f group by event
      ) t
    )
    select jsonb_build_object(
      'series', (select j from series_json),
      'cards',  (select j from cards_json),
      'trial_invites', case when p_page in ('all','index','index:trial') then
        (select jsonb_build_object('pv',count(*),'uv',count(distinct person)) from views where is_trial_invite) end,
      'channels', (select coalesce(jsonb_agg(to_jsonb(t) order by t.pv desc,t.channel),'[]'::jsonb) from channel_totals t),
      'banners', case when p_page in ('all','index','index:home') then
        (select coalesce(jsonb_agg(to_jsonb(b) order by b.impressions desc, b.clicks desc,
           b.name, b.campaign_id, b.revision desc, b.position nulls last, b.destination), '[]'::jsonb) from banner_rows b)
        else null end,
      'exclude_self', p_exclude_uid is not null,
      'exclude_admins', p_exclude_uid is not null,
      'excluded_preview_pv', (select count(*) from scoped where event='page_view' and is_preview),
      'excluded_pv', (select count(*) from scoped where event='page_view' and not is_preview and is_admin),
      'nav_basis', 'target-v1',
      'nav',    (select j from nav_json),
      'pages',  (select j from pages_json),
      'refs',   (select j from refs_json),
      'events', (select j from events_json)
    )
  );
end;
$$;

-- Only the authenticated application server may choose the operator for this aggregate.
revoke all on function public.analytics_overview_channels(timestamptz, timestamptz, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.analytics_overview_channels(timestamptz, timestamptz, text, text, uuid, text) to service_role;
notify pgrst, 'reload schema';
commit;
