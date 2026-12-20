-- REQ-178, additive. Apply only after approval and backup. Disable /guides before rollback.
-- Rollback: retain all six tables and external images, revoke RPC execution from service_role.
-- Only after an export has been verified may a DBA remove these functions and dependent tables.
begin;
create table if not exists public.guide_posts (
 id uuid primary key, owner_id uuid not null references auth.users on delete cascade,
 state text not null default 'draft' check(state in ('draft','pending','approved','returned','live','withdrawn','deleted')),
 revision integer not null default 0, document jsonb not null default '{}',
 published jsonb, public_revision integer, first_published_at timestamptz, published_at timestamptz, expires_at timestamptz,
 updated_at timestamptz not null default now(), note text not null default '',
 evidence text, pending_expiry timestamptz, views bigint not null default 0
);
create index if not exists guide_posts_owner on public.guide_posts(owner_id,updated_at desc);
create index if not exists guide_posts_feed on public.guide_posts(first_published_at desc,id) where published is not null;
create table if not exists public.guide_audit (
 post_id uuid not null references public.guide_posts on delete cascade, revision integer not null,
 actor uuid references auth.users on delete set null, decision text not null, detail jsonb not null,
 created_at timestamptz not null default now(), primary key(post_id,revision)
);
create table if not exists public.guide_media (
 id text primary key check(id ~ '^photo-[0-9a-f-]{36}$'), owner_id uuid not null references auth.users on delete cascade,
 sha text not null, mime text not null, bytes integer not null check(bytes between 1 and 5242880),
 created_at timestamptz not null default now()
);
create index if not exists guide_media_owner on public.guide_media(owner_id,created_at);
create table if not exists public.guide_readers (
 user_id uuid primary key references auth.users on delete cascade,
 likes jsonb not null default '[]', saved jsonb not null default '{}', folders jsonb not null default '["默认收藏夹"]',
 history jsonb not null default '[]', prefs jsonb not null default '[]'
);
create index if not exists guide_reader_saves on public.guide_readers using gin(saved);
create index if not exists guide_reader_likes on public.guide_readers using gin(likes);
create table if not exists public.guide_comments (
 id uuid primary key, post_id uuid not null references public.guide_posts on delete cascade,
 owner_id uuid not null references auth.users on delete cascade,
 body text not null check(char_length(body) between 1 and 1000), created_at timestamptz not null default now()
);
create index if not exists guide_comments_article on public.guide_comments(post_id,created_at);
create table if not exists public.guide_reads (
 post_id uuid references public.guide_posts on delete cascade, visit_hash text not null,
 viewed_on date not null default current_date,primary key(post_id,viewed_on,visit_hash)
);
create index if not exists guide_reads_cleanup on public.guide_reads(viewed_on);

alter table public.guide_posts enable row level security;
alter table public.guide_audit enable row level security;
alter table public.guide_media enable row level security;
alter table public.guide_readers enable row level security;
alter table public.guide_comments enable row level security;
alter table public.guide_reads enable row level security;
revoke all on public.guide_posts,public.guide_audit,public.guide_media,public.guide_readers,public.guide_comments,public.guide_reads from public,anon,authenticated;

-- No raw UUID, e-mail or private work fields are projected into the public catalog.
create or replace function public.guide_public_post(p public.guide_posts, with_body boolean)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
 select (case when with_body then p.published else p.published-'rich'-'media'-'text'-'references' end)
 || jsonb_build_object('id',p.id,'versionId',p.public_revision::text,'first',p.first_published_at,'publishedAt',p.published_at,
 'by',coalesce(nullif(left(u.raw_user_meta_data->>'display_name',60),''),'攻略作者'),
 'uid',pr.tag_num::text,'base',jsonb_build_array(p.views,
   (select count(*) from public.guide_readers where likes ? p.id::text),
   (select count(*) from public.guide_readers where saved ? p.id::text),
   (select count(*) from public.guide_comments where post_id=p.id)))
 from auth.users u left join public.user_profiles pr on pr.user_id=u.id
 where u.id=p.owner_id and p.published is not null and (p.expires_at is null or p.expires_at>now())
$$;
revoke all on function public.guide_public_post(public.guide_posts,boolean) from public,anon,authenticated;

create or replace function public.guide_command(p_actor uuid,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 admin boolean:=false; post public.guide_posts; reader public.guide_readers; file public.guide_media;
 k text:=p_input->>'id'; pid uuid; data jsonb; doc jsonb; next_state text; folder text;
 recorded boolean:=false; reason text:=coalesce(btrim(p_input->>'note'),'');
begin
 if p_actor is not null then
  select coalesce(raw_app_meta_data->>'role'='superadmin',false) into admin from auth.users where id=p_actor;
  if not found then raise exception '登录已失效' using errcode='42501'; end if;
 elsif p_action not in ('catalog','references','post','view','media') then
  raise exception '请登录后操作' using errcode='42501';
 end if;
 if p_action in ('approve','return','publish','queue','inspect') and not admin then
  raise exception '需要站点审阅权限' using errcode='42501';
 end if;
 if p_action='references' then
  select coalesce(jsonb_agg(jsonb_build_object('guideId',t.id,'versionId',t.public_revision::text,
   'href','/guides/#post/'||t.id,'title',t.published->>'title',
   'references',coalesce((select jsonb_agg(jsonb_build_object('key',v->'key','blockId',v->'blockId','ref',v->'ref'))
    from jsonb_array_elements(t.published->'references') v),'[]'::jsonb)) order by t.id),'[]'::jsonb) into data
   from (select * from public.guide_posts where published is not null and (expires_at is null or expires_at>now())
    order by id limit 100 offset coalesce((p_input->>'offset')::int,0)) t;
  return jsonb_build_object('rows',data);
 end if;
 if p_action='catalog' then
  select coalesce(jsonb_agg(public.guide_public_post(t::public.guide_posts,false) order by t.first_published_at desc,t.id),'[]') into data
  from (select * from public.guide_posts where published is not null and (expires_at is null or expires_at>now())
    order by first_published_at desc,id limit 100 offset coalesce((p_input->>'offset')::int,0)) t;
  return jsonb_build_object('rows',data);
 end if;
 if p_action='mine' then
  select to_jsonb(r)-'user_id' into data from public.guide_readers r where user_id=p_actor;
  return coalesce(data,'{}')||jsonb_build_object('admin',admin);
 end if;
 if p_action in ('drafts','queue') then
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'revision',p.revision,'state',p.state,
   'hasPublic',p.published is not null,'expired',p.published is not null and coalesce(p.expires_at<=now(),false),'title',(case when p_action='queue' and p.state='draft' then p.published else p.document end)->>'title','updated',p.updated_at,'note',p.note,
   'by',coalesce(nullif(left(u.raw_user_meta_data->>'display_name',60),''),'攻略作者')) order by p.updated_at desc),'[]') into data
  from public.guide_posts p join auth.users u on p.owner_id=u.id where
   (p_action='drafts' and p.owner_id=p_actor and p.state<>'deleted') or
   (p_action='queue' and (p.state in ('pending','approved','returned','live') or p.published is not null));
  return jsonb_build_object('rows',data);
 end if;
 if p_action='upload' then
  perform pg_advisory_xact_lock(hashtext(p_actor::text));
  if exists(select 1 from public.guide_media where id=k and owner_id=p_actor and sha=p_input->>'sha') then
   return jsonb_build_object('id',k);
  end if;
  if (select count(*) from public.guide_media where owner_id=p_actor and created_at>now()-interval '24 hours')>=100 then
   raise exception '今日上传量已达上限';
  end if;
  insert into public.guide_media(id,owner_id,sha,mime,bytes) values(k,p_actor,p_input->>'sha',p_input->>'mime',(p_input->>'bytes')::int)
    on conflict do nothing;
  select * into file from public.guide_media where id=k and owner_id=p_actor and sha=p_input->>'sha';
  if not found then raise exception '图片编号冲突'; end if;
  return jsonb_build_object('id',k);
 end if;
 if p_action='media' then
  select * into file from public.guide_media where id=k;
  if not found or not (coalesce(file.owner_id=p_actor,false) or exists(
   select 1 from public.guide_posts p where
    (p.published->'media' ? k and (p.expires_at is null or p.expires_at>now())) or
    (admin and p.state in ('pending','approved','returned') and p.document->'media' ? k)
  )) then raise exception '图片不可用' using errcode='P0002'; end if;
  return jsonb_build_object('id',file.id,'sha',file.sha,'bytes',file.bytes,'mime',file.mime);
 end if;
 if p_action in ('prefs','remove','unlike','forget','clear','folder','move') then
  if p_action='move' then pid:=k::uuid;end if;
 else pid:=k::uuid; end if;

 if p_action='save' and (p_input->>'revision')::int=0 then
  insert into public.guide_posts(id,owner_id) values(pid,p_actor) on conflict do nothing;
 end if;
 if pid is not null then
  if p_action='post' then select * into post from public.guide_posts where id=pid;
  else select * into post from public.guide_posts where id=pid for update; end if;
  if not found then raise exception '攻略不可用' using errcode='P0002'; end if;
 end if;

 if p_action in ('work','inspect') then
  if (p_action='work' and post.owner_id<>p_actor) or post.state='deleted' or (p_action='inspect' and post.state in ('draft','withdrawn') and post.published is null) then
   raise exception '稿件不可用' using errcode='42501';
  end if;
  data:=jsonb_build_object('id',pid,'revision',post.revision,'state',post.state,'note',post.note,
   'doc',case when p_action='inspect' and post.state='draft' then post.published else post.document end,
   'hasPublic',post.published is not null,'expired',post.published is not null and coalesce(post.expires_at<=now(),false),'updated',post.updated_at,
   'by',(select coalesce(nullif(left(raw_user_meta_data->>'display_name',60),''),'攻略作者') from auth.users where id=post.owner_id));
  if admin and p_action='inspect' then
   data:=data||jsonb_build_object('evidence',post.evidence,'expiry',post.pending_expiry,
    'attribution',coalesce((select detail->'attribution' from public.guide_audit
      where post_id=pid and decision='approve' and revision<=post.revision order by revision desc limit 1),'{}'::jsonb));
  end if;
  return data;
 end if;
 if p_action in ('save','submit','approve','return','publish','revise','withdraw','delete') then
  if p_action in ('save','submit','revise','delete') and post.owner_id<>p_actor or
     p_action='withdraw' and not admin and post.owner_id<>p_actor then
   raise exception '仅作者可操作' using errcode='42501';
  end if;
  -- Lost response after a committed save. An identical retry may acknowledge the
  -- very next draft version, never a later revision or a different document.
  if p_action='save' and post.state='draft' and post.revision=(p_input->>'revision')::int+1
     and post.document=p_input->'doc' then
   return jsonb_build_object('id',pid,'revision',post.revision,'state',post.state,'replayed',true);
  end if;
  if post.revision is distinct from (p_input->>'revision')::integer then
   raise exception '已有其他修改，请重新读取后核对' using errcode='40001';
  end if;
  doc:=post.document;
  if p_action='save' and post.state in ('draft','returned') then
   doc:=p_input->'doc';next_state:='draft';
   if exists(select 1 from jsonb_array_elements_text(doc->'media') m(id)
    where not exists(select 1 from public.guide_media f where f.id=m.id and f.owner_id=p_actor)) then
    raise exception '图片未同步或不属于当前作者';
   end if;
  elsif p_action='submit' and post.state in ('draft','returned') then
   if coalesce(btrim(doc->>'title'),'')='' or coalesce(btrim(doc->>'text'),'')='' or
     coalesce(doc->>'specId','')='' or coalesce(doc->>'origin','') not in ('original','reprint') or
     (doc->>'origin'='reprint' and (coalesce(btrim(doc->>'credit'),'')='' or coalesce(doc->>'source','') !~ '^https?://')) then
    raise exception '请填写标题、正文、职业专精及内容声明';
   end if;
   next_state:='pending';
  elsif p_action='approve' and post.state='pending' then
   if (p_input->'checks') is distinct from '[true,true,true]'::jsonb then raise exception '请完成三项人工核对'; end if;
   post.evidence:=nullif(btrim(p_input->>'evidence'),'');
   post.pending_expiry:=nullif(p_input->>'expiry','')::timestamptz;
   if doc->>'origin'='reprint' and post.evidence is null then raise exception '请填写授权凭据索引'; end if;
   if post.pending_expiry<=now() then raise exception '授权已过期'; end if;
   next_state:='approved';
  elsif p_action='return' and post.state in ('pending','approved') and reason<>'' then next_state:='returned';
  elsif p_action='publish' and post.state='approved' then
   if post.pending_expiry<=now() then raise exception '授权已过期，请退回补充'; end if;
   post.published:=doc;post.published_at:=now();post.first_published_at:=coalesce(post.first_published_at,now());
   post.expires_at:=post.pending_expiry;next_state:='live';
  elsif p_action='withdraw' and post.published is not null then
   post.published:=null;next_state:=case when post.state='draft' then 'draft' else 'withdrawn' end;
  elsif p_action='revise' and post.state in ('live','withdrawn','pending','approved') then next_state:='draft';
  elsif p_action='delete' and post.state in ('draft','returned') and post.published is null then
   next_state:='deleted';doc:='{}';
  else raise exception '当前稿件状态不允许此操作'; end if;
  update public.guide_posts set revision=revision+1,state=next_state,document=doc,
    note=case when p_action='return' then reason when p_action='save' then note else '' end,
    evidence=case when next_state in ('approved','live') then post.evidence end,
    pending_expiry=case when next_state in ('approved','live') then post.pending_expiry end,
    published=post.published,public_revision=case when next_state='live' then post.revision+1 else public_revision end,first_published_at=post.first_published_at,published_at=post.published_at,expires_at=post.expires_at,
    updated_at=now() where id=pid returning * into post;
  if p_action<>'save' then
   insert into public.guide_audit(post_id,revision,actor,decision,detail)
    values(pid,post.revision,p_actor,p_action,(p_input-'id'-'revision')||
     case when p_action='submit' then jsonb_build_object('submitted',doc) else '{}'::jsonb end);
  end if;
  return jsonb_build_object('id',pid,'revision',post.revision,'state',post.state);
 end if;

 if pid is not null and (post.published is null or post.expires_at<=now()) then
  raise exception '攻略已撤回或暂不可用' using errcode='P0002';
 end if;
 if p_action='post' then
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'text',c.body,'time',c.created_at,
   'by',coalesce(nullif(left(u.raw_user_meta_data->>'display_name',60),''),'玩家'),
   'canRemove',admin or coalesce(c.owner_id=p_actor,false)) order by c.created_at desc),'[]') into data
  from (select * from public.guide_comments where post_id=pid order by created_at desc limit 100 offset coalesce((p_input->>'offset')::int,0)) c
   join auth.users u on u.id=c.owner_id;
  return jsonb_build_object('article',public.guide_public_post(post,true),'comments',data);
 end if;
 if p_action='view' then
  insert into public.guide_reads(post_id,visit_hash) values(pid,p_input->>'hash') on conflict do nothing;
  recorded:=found;
  if recorded then
   update public.guide_posts set views=views+1 where id=pid;
   delete from public.guide_reads where viewed_on<current_date-1;
  end if;
  if p_actor is null then return jsonb_build_object('recorded',recorded);end if;
 end if;
 if p_action='comment' then
  insert into public.guide_comments(id,post_id,owner_id,body) values((p_input->>'commentId')::uuid,pid,p_actor,btrim(p_input->>'text'));
  return jsonb_build_object('commentId',p_input->>'commentId');
 elsif p_action='uncomment' then
  delete from public.guide_comments where id=(p_input->>'commentId')::uuid and post_id=pid and (owner_id=p_actor or admin);
  if not found then raise exception '不能删除这条评论' using errcode='42501';end if;
  return jsonb_build_object('commentId',p_input->>'commentId');
 end if;
 insert into public.guide_readers(user_id) values(p_actor) on conflict do nothing;
 select * into reader from public.guide_readers where user_id=p_actor for update;
 folder:=btrim(p_input->>'folder');
 case p_action
  when 'view' then
   reader.history:=jsonb_build_array(k)||(reader.history-k);
   if jsonb_array_length(reader.history)>300 then reader.history:=reader.history-300;end if;
  when 'like' then reader.likes:=jsonb_build_array(k)||(reader.likes-k);
  when 'unlike' then reader.likes:=reader.likes-k;
  when 'move' then
   if not reader.folders ? folder then reader.folders:=reader.folders||jsonb_build_array(folder);end if;
   reader.saved:=reader.saved||jsonb_build_object(k,folder);
  when 'remove' then reader.saved:=reader.saved-k;
  when 'forget' then reader.history:=reader.history-k;
  when 'clear' then reader.history:='[]';
  when 'prefs' then reader.prefs:=p_input->'prefs';
  when 'folder' then
   if folder='默认收藏夹' or not reader.folders ? folder then raise exception '请选择自建收藏夹';end if;
   reader.folders:=reader.folders-folder;
   select coalesce(jsonb_object_agg(key,case when value=folder then '默认收藏夹' else value end),'{}') into reader.saved from jsonb_each_text(reader.saved);
  else raise exception '不支持的操作';
 end case;
 update public.guide_readers set likes=reader.likes,saved=reader.saved,folders=reader.folders,history=reader.history,prefs=reader.prefs where user_id=p_actor;
 return jsonb_build_object('recorded',recorded,'ok',true);
end $$;
revoke all on function public.guide_command(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.guide_command(uuid,text,jsonb) to service_role;
commit;
