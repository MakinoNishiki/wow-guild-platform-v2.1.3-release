-- REQ-225. Apply before seeding. Roll back by disabling the routes and collector;
-- retain all private tables for reactivation. Export comments/likes before any removal.
begin;
create table if not exists public.blue_news_articles (
  slug text primary key check (slug ~ '^[a-f0-9]{32}$'),
  url text not null unique,
  product text not null check (product in ('forever','retail')),
  source text not null check (source in ('国服公告','美服蓝帖')),
  published_at timestamptz not null,
  title text not null, summary text not null,
  payload jsonb not null, published boolean not null default true,
  first_published_at timestamptz not null default now(),
  last_revised_at timestamptz not null default now()
);
create index if not exists blue_news_recent on public.blue_news_articles (published_at desc,slug) where published;
-- A rebuilt collector cache can start at revision 1 again. The database keeps the
-- publication history and appends once per observed content change.
create or replace function public.blue_news_keep_history() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare history jsonb := coalesce(old.payload->'history','[]'::jsonb);
begin
  if new.payload->>'digest' is distinct from old.payload->>'digest' then
    history := jsonb_build_array(jsonb_build_object('time',to_char(now() at time zone 'Asia/Shanghai','YYYY-MM-DD HH24:MI'),'title',new.title)) || history;
  end if;
  if old.payload->>'digest' is distinct from new.payload->>'digest'
     or old.payload->'translation' is distinct from new.payload->'translation'
     or old.title is distinct from new.title or old.summary is distinct from new.summary then
    new.last_revised_at := now();
  end if;
  new.payload := new.payload || jsonb_build_object('history',history,'revision',jsonb_array_length(history));
  return new;
end $$;
drop trigger if exists blue_news_keep_history on public.blue_news_articles;
create trigger blue_news_keep_history before update of payload on public.blue_news_articles
  for each row execute function public.blue_news_keep_history();
create table if not exists public.blue_news_likes (
  slug text references public.blue_news_articles on delete cascade,
  user_id uuid references auth.users on delete cascade, primary key (slug,user_id)
);
create table if not exists public.blue_news_comments (
  id uuid primary key, slug text not null references public.blue_news_articles on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  display_name text not null, body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now(), hidden boolean not null default false
);
create index if not exists blue_news_comment_thread on public.blue_news_comments(slug,created_at,id) where not hidden;
create table if not exists public.blue_news_views (
  slug text references public.blue_news_articles on delete cascade,
  visitor text, last_seen timestamptz not null, visits bigint not null default 1,
  primary key (slug,visitor)
);
alter table public.blue_news_articles enable row level security;
alter table public.blue_news_likes enable row level security;
alter table public.blue_news_comments enable row level security;
alter table public.blue_news_views enable row level security;
create or replace view public.blue_news_feed as
 select a.slug,a.url,a.product,a.source,a.published_at,a.title,a.summary,
 (select coalesce(sum(v.visits),0) from public.blue_news_views v where v.slug=a.slug) as views,
 (select count(*) from public.blue_news_likes l where l.slug=a.slug) as likes,
 (select count(*) from public.blue_news_comments c where c.slug=a.slug and not c.hidden) as comments,
 a.payload->>'author' as author
 from public.blue_news_articles a where a.published;
create or replace view public.blue_news_facets as select product,source,count(*) as total from public.blue_news_articles where published group by product,source;
revoke all on public.blue_news_facets from public,anon,authenticated;
grant select on public.blue_news_facets to service_role;
create or replace function public.blue_news_react(p_slug text,p_action text,p_user uuid,p_value jsonb)
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  if not exists(select 1 from blue_news_articles where slug=p_slug and published for share) then
    raise exception 'unknown article' using errcode='P0002';
  end if;
  if p_action='view' then
    insert into blue_news_views(slug,visitor,last_seen) values(p_slug,p_value->>'visitor',now())
    on conflict(slug,visitor) do update set last_seen=excluded.last_seen,visits=blue_news_views.visits+1
    where blue_news_views.last_seen<=now()-interval '30 minutes';
  elsif p_user is null then raise insufficient_privilege;
  elsif p_action='like' then
    if (p_value->>'liked')::boolean then insert into blue_news_likes values(p_slug,p_user) on conflict do nothing;
    else delete from blue_news_likes where slug=p_slug and user_id=p_user; end if;
  elsif p_action='comment' then
    perform pg_advisory_xact_lock(hashtextextended('blue-news-comment:'||p_user::text,0));
    if not exists(select 1 from blue_news_comments where id=(p_value->>'id')::uuid)
       and (select count(*) from blue_news_comments where user_id=p_user and created_at>now()-interval '1 minute')>=5 then
      raise exception 'comment rate limited' using errcode='P0429';
    end if;
    insert into blue_news_comments(id,slug,user_id,display_name,body)
    values((p_value->>'id')::uuid,p_slug,p_user,p_value->>'name',p_value->>'text') on conflict(id) do nothing;
    if not exists(select 1 from blue_news_comments where id=(p_value->>'id')::uuid and slug=p_slug and user_id=p_user and body=p_value->>'text') then
      raise exception 'comment id conflict' using errcode='23505';
    end if;
  elsif p_action='delete' then
    update blue_news_comments set hidden=true where slug=p_slug and id=(p_value->>'id')::uuid
      and (user_id=p_user or coalesce((p_value->>'moderator')::boolean,false));
    if not found then raise insufficient_privilege; end if;
  else raise exception 'unknown action'; end if;
end $$;
revoke all on public.blue_news_articles,public.blue_news_feed,public.blue_news_likes,public.blue_news_comments,public.blue_news_views from public,anon,authenticated;
grant select,insert,update,delete on public.blue_news_articles,public.blue_news_likes,public.blue_news_comments,public.blue_news_views to service_role;
grant select on public.blue_news_feed to service_role;
revoke all on function public.blue_news_react(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.blue_news_react(text,text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
