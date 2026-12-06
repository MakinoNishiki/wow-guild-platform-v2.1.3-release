-- REQ-225: apply after sql/65. Original source, reactions and revision history stay intact.
begin;

-- One inclusion rule for list, detail, counts, sitemap and interaction checks.
-- Match the Chinese title, summary and rich-text checks in translation.complete().
create or replace view public.blue_news_public_articles as
 select a.slug,a.url,a.product,a.source,a.published_at,
   case when a.source='美服蓝帖' then a.payload#>>'{translation,title}' else a.title end as title,
   case when a.source='美服蓝帖' then a.payload#>>'{translation,summary}' else a.summary end as summary,
   a.payload,a.last_revised_at,
   case when a.payload->>'stage'='ptr' then 'ptr' else 'standard' end as stage,
   a.payload->>'coverageTopic' as coverage_topic,
   case when a.source='国服公告' and a.payload->>'stage' is distinct from 'ptr'
          and a.payload->>'coverageKind' in ('preview','release') then a.payload->>'coverageKind' end as coverage_kind,
   case when a.source='国服公告' and a.payload->>'stage' is distinct from 'ptr'
          and a.payload->>'coverageKind'='release' and (a.payload->>'coverageReleaseDate') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        then a.payload->>'coverageReleaseDate' end as release_date
 from public.blue_news_articles a
 where a.published and (a.source='国服公告' or (
   a.source='美服蓝帖' and not exists (
     select from (values ('title'),('summary'),('bodyHtml')) as required(field)
     where jsonb_typeof(a.payload->'translation'->required.field) is distinct from 'string'
       or regexp_replace(a.payload->'translation'->>required.field,'<[^>]+>','','g') collate "C" !~ '[㐀-鿿]'
   )
 ));

create or replace view public.blue_news_feed as
 select a.slug,a.url,a.product,a.source,a.published_at,a.title,a.summary,
   (select coalesce(sum(v.visits),0) from public.blue_news_views v where v.slug=a.slug) as views,
   (select count(*) from public.blue_news_likes l where l.slug=a.slug) as likes,
   (select count(*) from public.blue_news_comments c where c.slug=a.slug and not c.hidden) as comments,
   a.payload->>'author' as author,a.stage,a.coverage_topic,a.coverage_kind,a.release_date
 from public.blue_news_public_articles a;

create or replace view public.blue_news_facets as
 select product,source,count(*) as total,stage from public.blue_news_feed group by product,source,stage;
revoke all on public.blue_news_public_articles,public.blue_news_feed,public.blue_news_facets from public,anon,authenticated;
grant select on public.blue_news_public_articles,public.blue_news_feed,public.blue_news_facets to service_role;

-- Keep the SQL65 interaction API and its original validation. Take the article lock
-- before checking public visibility so a concurrent withdrawal cannot race a write.
create or replace function public.blue_news_react(p_slug text,p_action text,p_user uuid,p_value jsonb)
returns void language plpgsql set search_path=public,pg_temp as $$
begin
  perform 1 from blue_news_articles where slug=p_slug for share;
  if not exists(select 1 from blue_news_public_articles where slug=p_slug) then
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
revoke all on function public.blue_news_react(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.blue_news_react(text,text,uuid,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
