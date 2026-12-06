-- REQ-226 首页运营。依赖 SQL 63 的私有资源对象。回退应用可停用首页入口；
-- 保留配置、审计与已引用的资源。此迁移可重复执行，不重置运营排期。
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE IF NOT EXISTS public.portal_home_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 revision integer NOT NULL DEFAULT 0,
 slot_order integer[] NOT NULL DEFAULT ARRAY[0,1,2],
 modules text[] NOT NULL DEFAULT ARRAY['trial','fonts','planner','drops','token','news']
);
INSERT INTO public.portal_home_settings DEFAULT VALUES ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.portal_campaigns (
 id uuid PRIMARY KEY, draft_revision integer NOT NULL DEFAULT 1,
 live_revision integer, published_at timestamptz, deleted boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS public.portal_campaign_versions (
 campaign_id uuid NOT NULL REFERENCES public.portal_campaigns(id), revision integer NOT NULL,
 slot integer NOT NULL CHECK (slot BETWEEN 0 AND 2), name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
 target text NOT NULL CHECK(length(target) BETWEEN 1 AND 2048), kind text NOT NULL CHECK(kind IN ('自营推荐','商务合作')),
 image text NOT NULL, object_id text REFERENCES public.resource_objects(id),
 start_at timestamptz NOT NULL, end_at timestamptz NOT NULL CHECK(end_at > start_at),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=500), PRIMARY KEY(campaign_id,revision)
);
CREATE INDEX IF NOT EXISTS portal_campaign_image_ref ON public.portal_campaign_versions(object_id) WHERE object_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.portal_home_audit (
 request_id uuid PRIMARY KEY, actor uuid NOT NULL, action text NOT NULL, input jsonb NOT NULL,
 applied_at timestamptz NOT NULL DEFAULT now()
);
DO $$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['portal_home_settings','portal_campaigns','portal_campaign_versions','portal_home_audit'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', n);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role', n);
 END LOOP;
END $$;

-- 自营职业测试是已确认的首发活动。后续撤下/删除或改期均由运营决定。
WITH seeded AS (
 INSERT INTO public.portal_campaigns(id,live_revision,published_at)
 VALUES('00000000-0000-4000-8000-000000000226',1,now()) ON CONFLICT DO NOTHING RETURNING id
)
INSERT INTO public.portal_campaign_versions(campaign_id,revision,slot,name,target,kind,image,start_at,end_at)
SELECT id,1,0,'雾中的车辙','/trial/','自营推荐','/trial/road.png',now(),now()+interval '1 year' FROM seeded;

CREATE OR REPLACE FUNCTION public.portal_version_json(v public.portal_campaign_versions)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('revision',v.revision,'slot',v.slot,'name',v.name,'target',v.target,
   'img',v.image,'kind',v.kind,'start',floor(extract(epoch FROM v.start_at)*1000)::bigint,
   'end',floor(extract(epoch FROM v.end_at)*1000)::bigint)
$$;
CREATE OR REPLACE FUNCTION public.portal_home()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH live AS (
  SELECT c.id,c.published_at,v AS entry FROM public.portal_campaigns c JOIN public.portal_campaign_versions v
   ON (v.campaign_id,v.revision)=(c.id,c.live_revision) WHERE NOT c.deleted
 ), winners AS (
  SELECT DISTINCT ON ((entry).slot) id,entry FROM live
   WHERE (entry).start_at <= now() AND now() < (entry).end_at
   ORDER BY (entry).slot,published_at DESC,id
 ), upcoming AS (
  SELECT (entry).start_at AS moment FROM live WHERE (entry).start_at>now()
  UNION ALL SELECT (entry).end_at FROM live WHERE (entry).end_at>now()
 )
 SELECT jsonb_build_object('modules',s.modules,'banners',coalesce((SELECT jsonb_agg(
   public.portal_version_json(w.entry)||jsonb_build_object('id',w.id)
   ORDER BY array_position(s.slot_order,(w.entry).slot)) FROM winners w),'[]'),
   'nextChange',(SELECT min(moment) FROM upcoming))
 FROM public.portal_home_settings s WHERE singleton
$$;

CREATE OR REPLACE FUNCTION public.portal_admin_snapshot()
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT public.portal_home() || jsonb_build_object('order',s.slot_order,'revision',s.revision,'items',
   coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'draft',public.portal_version_json(d)||jsonb_build_object('note',d.note),
   'live',CASE WHEN l.campaign_id IS NOT NULL THEN public.portal_version_json(l)||jsonb_build_object('note',l.note) END,
   'publishedAt',floor(extract(epoch FROM c.published_at)*1000)::bigint) ORDER BY c.id)
   FROM public.portal_campaigns c JOIN public.portal_campaign_versions d ON (d.campaign_id,d.revision)=(c.id,c.draft_revision)
   LEFT JOIN public.portal_campaign_versions l ON (l.campaign_id,l.revision)=(c.id,c.live_revision) WHERE NOT c.deleted),'[]'))
 FROM public.portal_home_settings s WHERE singleton
$$;

CREATE OR REPLACE FUNCTION public.portal_media(p_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('storage_key',o.storage_key,'mime',o.mime) FROM public.resource_objects o
 WHERE o.id=p_id AND o.kind='image' AND o.status='ready' AND EXISTS (
  SELECT 1 FROM jsonb_array_elements(public.portal_home()->'banners') b WHERE b->>'img'='/api/portal/media/'||o.id)
$$;

-- 历史发布的图片也受保护，资源清理不能先删除磁盘文件再发现引用。
CREATE OR REPLACE FUNCTION public.portal_guard_object_cleanup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.status='deleting' AND EXISTS(SELECT 1 FROM public.portal_campaign_versions WHERE object_id=NEW.id) THEN
  RAISE EXCEPTION 'RESOURCE_REFERENCED: 图片仍被首页活动修订引用';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS portal_protect_image ON public.resource_objects;
CREATE TRIGGER portal_protect_image BEFORE UPDATE OF status ON public.resource_objects
 FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM OLD.status) EXECUTE FUNCTION public.portal_guard_object_cleanup();

CREATE OR REPLACE FUNCTION public.portal_command(p_actor uuid,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.portal_home_settings%ROWTYPE; c public.portal_campaigns%ROWTYPE; receipt public.portal_home_audit%ROWTYPE;
 request uuid; campaign uuid; v jsonb; image_id text; version integer; new_order integer[]; cards text[];
BEGIN
 IF (SELECT raw_app_meta_data->>'role' FROM auth.users WHERE id=p_actor) IS DISTINCT FROM 'superadmin' THEN
  RAISE EXCEPTION 'PORTAL_FORBIDDEN'; END IF;
 IF p_action='state' THEN RETURN public.portal_admin_snapshot(); END IF;
 IF p_action NOT IN ('order','modules','save','publish','withdraw','delete') THEN RAISE EXCEPTION 'PORTAL_INVALID'; END IF;
 request=(p_input->>'requestId')::uuid;
 IF request IS NULL OR jsonb_typeof(p_input->'expectedRevision') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'PORTAL_INVALID'; END IF;
 SELECT * INTO s FROM public.portal_home_settings WHERE singleton FOR UPDATE;
 SELECT * INTO receipt FROM public.portal_home_audit WHERE request_id=request;
 IF FOUND THEN
  IF receipt.actor<>p_actor OR receipt.action<>p_action OR receipt.input<>p_input THEN RAISE EXCEPTION 'PORTAL_CONFLICT'; END IF;
  RETURN public.portal_admin_snapshot();
 END IF;
 IF s.revision IS DISTINCT FROM (p_input->>'expectedRevision')::integer THEN RAISE EXCEPTION 'PORTAL_CONFLICT'; END IF;
 IF p_action='order' THEN
  SELECT array_agg(x::integer ORDER BY i) INTO new_order FROM jsonb_array_elements_text(p_input->'order') WITH ORDINALITY AS z(x,i);
  IF coalesce(cardinality(new_order),0)<>3 OR NOT new_order @> ARRAY[0,1,2] THEN RAISE EXCEPTION 'PORTAL_INVALID'; END IF;
  UPDATE public.portal_home_settings SET slot_order=new_order WHERE singleton;
 ELSIF p_action='modules' THEN
  SELECT array_agg(x ORDER BY i) INTO cards FROM jsonb_array_elements_text(p_input->'modules') WITH ORDINALITY AS z(x,i);
  IF coalesce(cardinality(cards),0) NOT BETWEEN 2 AND 8 OR cards[1] IS DISTINCT FROM 'trial'
   OR NOT cards <@ ARRAY['trial','fonts','planner','drops','token','news','wishlist','ranks']
   OR (SELECT count(DISTINCT k) FROM unnest(cards) k)<>cardinality(cards) THEN RAISE EXCEPTION 'PORTAL_INVALID'; END IF;
  UPDATE public.portal_home_settings SET modules=cards WHERE singleton;
 ELSE
  campaign=(p_input->>'id')::uuid;
  IF campaign IS NULL THEN RAISE EXCEPTION 'PORTAL_INVALID'; END IF;
  SELECT * INTO c FROM public.portal_campaigns WHERE id=campaign;
  IF c.deleted OR (c.id IS NULL AND p_action<>'save') THEN RAISE EXCEPTION 'PORTAL_NOT_FOUND'; END IF;
  IF p_action='save' THEN
   v=p_input->'draft';
   IF jsonb_typeof(v) IS DISTINCT FROM 'object' OR v->>'img' IS NULL THEN RAISE EXCEPTION 'PORTAL_INVALID'; END IF;
   IF v->>'img' ~ '^/api/portal/media/[a-f0-9]{64}$' THEN
    -- 同资源清理共用此锁，保证对象检查与不可变引用一并生效。
    PERFORM pg_advisory_xact_lock(221,1);
    image_id=right(v->>'img',64);
    IF NOT EXISTS(SELECT 1 FROM public.resource_objects WHERE id=image_id AND kind='image' AND mime='image/png' AND status='ready') THEN
     RAISE EXCEPTION 'PORTAL_IMAGE'; END IF;
   ELSIF v->>'img' !~ '^/trial/(road\.png|scene-[1-6]\.webp)$' THEN RAISE EXCEPTION 'PORTAL_IMAGE'; END IF;
   version=coalesce(c.draft_revision,0)+1;
   INSERT INTO public.portal_campaigns(id,draft_revision) VALUES(campaign,version)
    ON CONFLICT(id) DO UPDATE SET draft_revision=excluded.draft_revision;
   INSERT INTO public.portal_campaign_versions(campaign_id,revision,slot,name,target,kind,image,object_id,start_at,end_at,note)
    VALUES(campaign,version,(v->>'slot')::integer,v->>'name',v->>'target',v->>'kind',v->>'img',image_id,
      to_timestamp((v->>'start')::bigint/1000.0),to_timestamp((v->>'end')::bigint/1000.0),coalesce(v->>'note',''));
  ELSIF p_action='publish' THEN
   UPDATE public.portal_campaigns SET live_revision=draft_revision,published_at=clock_timestamp() WHERE id=campaign;
  ELSE
   UPDATE public.portal_campaigns SET live_revision=NULL,published_at=NULL,deleted=p_action='delete' WHERE id=campaign;
  END IF;
 END IF;
 UPDATE public.portal_home_settings SET revision=revision+1 WHERE singleton;
 INSERT INTO public.portal_home_audit VALUES(request,p_actor,p_action,p_input,now());
 RETURN public.portal_admin_snapshot();
END $$;

REVOKE ALL ON FUNCTION public.portal_version_json(public.portal_campaign_versions),public.portal_home(),public.portal_admin_snapshot(),
 public.portal_media(text),public.portal_guard_object_cleanup(),public.portal_command(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.portal_home(),public.portal_media(text),public.portal_command(uuid,text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
