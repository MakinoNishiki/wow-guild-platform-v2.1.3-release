-- REQ-221：资源草稿、数据库绑定、持久任务与原子发布。
-- 仅在确认的隔离/目标库执行；回退先停后台写入并切回保留版本，不删除用户数据或资源表。
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.decor_catalog ADD COLUMN IF NOT EXISTS resource_archived boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.resource_objects (
 id text PRIMARY KEY CHECK(id ~ '^[a-f0-9]{64}$'),
 kind text NOT NULL CHECK(kind IN('image','model','font','sample','license')),
 mime text NOT NULL, bytes bigint NOT NULL CHECK(bytes>=0 AND bytes<=134217728),
 storage_key text NOT NULL CHECK(storage_key !~ '(^/|\\)' AND position('..' in storage_key)=0),
 status text NOT NULL DEFAULT 'ready' CHECK(status IN('processing','ready','failed','deleting')),
 metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.resource_entries (
 kind text NOT NULL CHECK(kind IN('decor','font','brand')), key text NOT NULL CHECK(length(key) BETWEEN 1 AND 160),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'), revision integer NOT NULL DEFAULT 1,
 published_revision integer NOT NULL DEFAULT 0, deleted boolean NOT NULL DEFAULT false,
 updated_by uuid NOT NULL REFERENCES auth.users(id), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(kind,key)
);
CREATE TABLE IF NOT EXISTS public.resource_releases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), base_id uuid,
 idempotency_key text NOT NULL UNIQUE, request jsonb NOT NULL,
 snapshot jsonb NOT NULL, created_by uuid NOT NULL REFERENCES auth.users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.resource_bindings (
 scope text NOT NULL, kind text NOT NULL CHECK(kind IN('decor','font','brand')), key text NOT NULL,
 slot text NOT NULL CHECK(slot IN('icon','preview','room','floor','model','original','sample','image','license')),
 object_id text REFERENCES public.resource_objects(id), options jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(options)='object'),
 PRIMARY KEY(scope,kind,key,slot)
);
CREATE TABLE IF NOT EXISTS public.resource_state (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), active_id uuid REFERENCES public.resource_releases(id), revision integer NOT NULL DEFAULT 0, draft_revision integer NOT NULL DEFAULT 0
);
INSERT INTO public.resource_state(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.resource_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor uuid NOT NULL REFERENCES auth.users(id),
 type text NOT NULL, status text NOT NULL CHECK(status IN('uploading','queued','processing','ready','failed','cancelled')),
 input jsonb NOT NULL DEFAULT '{}', result jsonb NOT NULL DEFAULT '{}', error text,
 received bigint NOT NULL DEFAULT 0, lease_until timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.resource_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor uuid NOT NULL REFERENCES auth.users(id),
 action text NOT NULL, subject text, detail jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
DO $$ DECLARE name text; BEGIN
 FOR name IN SELECT unnest(ARRAY['resource_objects','resource_entries','resource_releases','resource_bindings','resource_state','resource_jobs','resource_audit']) LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',name);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated, service_role',name);
  EXECUTE format('GRANT SELECT ON public.%I TO service_role',name);
 END LOOP;
END $$;

-- 服务端已验证账号，函数再核验数据库当前角色；所有变更共用维护锁。
CREATE OR REPLACE FUNCTION public.resource_command(p_actor uuid,p_action text,p_input jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE entry public.resource_entries%ROWTYPE; binding jsonb; item jsonb; v_id uuid; active uuid;
 result jsonb; snapshot jsonb; references_count bigint; assignments text; row_data jsonb; request_key text;
 records integer[]; plan_count bigint:=0; work_count bigint:=0; like_count bigint:=0; view_count bigint:=0; previous_write_mode text;
BEGIN
 IF p_action='maintenance' THEN
  -- 仅service_role可执行本函数；失权任务不再处理，上传暂存超过24小时失效。
  UPDATE public.resource_jobs j SET status='failed',error='权限已撤销或上传已过期，请重新创建任务',lease_until=NULL,updated_at=now()
   WHERE status IN('uploading','queued','processing') AND (
    NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=j.actor AND u.raw_app_meta_data->>'role'='superadmin')
    OR (status='uploading' AND updated_at<now()-interval '24 hours'));
  RETURN coalesce((SELECT jsonb_agg(id) FROM public.resource_jobs WHERE status IN('ready','failed','cancelled') AND updated_at<now()-interval '7 days'),'[]');
 END IF;
 IF (SELECT raw_app_meta_data->>'role' FROM auth.users WHERE id=p_actor) IS DISTINCT FROM 'superadmin'
 THEN RAISE EXCEPTION 'RESOURCE_FORBIDDEN: 仅网站超管可维护资源'; END IF;
 IF jsonb_typeof(p_input) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'RESOURCE_INVALID: 请求格式错误'; END IF;
 PERFORM pg_advisory_xact_lock(221,1);
 SELECT active_id INTO active FROM public.resource_state WHERE singleton FOR UPDATE;

 IF p_action='state' THEN
  RETURN jsonb_build_object('activeRelease',active,'draftRevision',(SELECT draft_revision FROM public.resource_state WHERE singleton),'entries',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY kind,key) FROM public.resource_entries e),'[]'),
   'bindings',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',kind,'key',key,'slot',slot,'objectId',object_id,'options',options)) FROM public.resource_bindings WHERE scope='draft'),'[]'),
   'objects',coalesce((SELECT jsonb_agg(to_jsonb(o)) FROM public.resource_objects o),'[]'),
   'jobs',coalesce((SELECT jsonb_agg(to_jsonb(j)) FROM (SELECT * FROM public.resource_jobs WHERE actor=p_actor ORDER BY created_at DESC LIMIT 50) j),'[]'),
   'releases',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT id,base_id,idempotency_key,request,created_at,created_by FROM public.resource_releases ORDER BY created_at DESC LIMIT 50) r),'[]'));
 ELSIF p_action='release' THEN
  RETURN (SELECT r.snapshot FROM public.resource_releases r WHERE id=(p_input->>'id')::uuid);
 ELSIF p_action='import' THEN
  IF jsonb_array_length(coalesce(p_input->'objects','[]'))>100 OR jsonb_array_length(coalesce(p_input->'entries','[]'))>100
  THEN RAISE EXCEPTION 'RESOURCE_INVALID: 导入批次过大'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(coalesce(p_input->'objects','[]')) LOOP
   INSERT INTO public.resource_objects(id,kind,mime,bytes,storage_key,status,metadata)
    VALUES(item->>'id',item->>'kind',item->>'mime',(item->>'bytes')::bigint,item->>'storage_key','ready',coalesce(item->'metadata','{}')) ON CONFLICT DO NOTHING;
  END LOOP;
  FOR item IN SELECT value FROM jsonb_array_elements(coalesce(p_input->'entries','[]')) LOOP
   IF NOT EXISTS(SELECT 1 FROM public.resource_entries WHERE kind=item->>'kind' AND key=item->>'key') THEN
    INSERT INTO public.resource_entries(kind,key,data,updated_by) VALUES(item->>'kind',item->>'key',item->'data',p_actor);
    FOR binding IN SELECT value FROM jsonb_array_elements(coalesce(item->'bindings','[]')) LOOP
     INSERT INTO public.resource_bindings(scope,kind,key,slot,object_id,options) VALUES('draft',item->>'kind',item->>'key',binding->>'slot',binding->>'objectId',coalesce(binding->'options','{}'));
    END LOOP;
   END IF;
  END LOOP;
  UPDATE public.resource_state SET draft_revision=draft_revision+1 WHERE singleton;
  RETURN jsonb_build_object('imported',true);
 ELSIF p_action='object' THEN
  INSERT INTO public.resource_objects(id,kind,mime,bytes,storage_key,status,metadata)
  VALUES(p_input->>'id',p_input->>'kind',p_input->>'mime',(p_input->>'bytes')::bigint,p_input->>'storage_key',coalesce(p_input->>'status','ready'),coalesce(p_input->'metadata','{}'))
  ON CONFLICT(id) DO NOTHING;
  RETURN (SELECT to_jsonb(o) FROM public.resource_objects o WHERE id=p_input->>'id');
 ELSIF p_action='claim-job' THEN
  IF EXISTS(SELECT 1 FROM public.resource_jobs WHERE status='processing' AND lease_until>now()) THEN RETURN NULL; END IF;
  UPDATE public.resource_jobs SET status='processing',lease_until=now()+interval '10 minutes',updated_at=now()
   WHERE id=(p_input->>'id')::uuid AND actor=p_actor AND (status='queued' OR (status='processing' AND lease_until<now())) RETURNING to_jsonb(resource_jobs.*) INTO result;
  RETURN result;
 ELSIF p_action='job' THEN
  IF p_input ? 'id' THEN
   SELECT to_jsonb(j) INTO result FROM public.resource_jobs j WHERE id=(p_input->>'id')::uuid AND actor=p_actor FOR UPDATE;
   IF result IS NULL THEN RAISE EXCEPTION 'RESOURCE_NOT_FOUND: 上传任务不存在'; END IF;
   UPDATE public.resource_jobs SET status=coalesce(p_input->>'status',status),received=coalesce((p_input->>'received')::bigint,received),
    result=coalesce(p_input->'result',public.resource_jobs.result),error=p_input->>'error',updated_at=now(),
    lease_until=CASE WHEN p_input->>'status'='processing' THEN now()+interval '10 minutes' ELSE NULL END
    WHERE id=(p_input->>'id')::uuid RETURNING to_jsonb(resource_jobs.*) INTO result;
  ELSE
   IF p_input->>'type'='upload' AND (SELECT count(*) FROM public.resource_jobs WHERE actor=p_actor AND type='upload' AND status IN('uploading','queued','processing'))>=2
   THEN RAISE EXCEPTION 'RESOURCE_LIMIT: 同时最多两个上传任务'; END IF;
   INSERT INTO public.resource_jobs(actor,type,status,input) VALUES(p_actor,p_input->>'type',p_input->>'status',p_input->'input') RETURNING to_jsonb(resource_jobs.*) INTO result;
  END IF;
  RETURN result;
 ELSIF p_action='save' OR p_action='delete' THEN
  IF p_input->>'kind' NOT IN('decor','font','brand') OR length(coalesce(p_input->>'key','')) NOT BETWEEN 1 AND 160
  THEN RAISE EXCEPTION 'RESOURCE_INVALID: 条目类型或编号错误'; END IF;
  SELECT * INTO entry FROM public.resource_entries WHERE kind=p_input->>'kind' AND key=p_input->>'key' FOR UPDATE;
  IF coalesce(entry.revision,0) IS DISTINCT FROM (p_input->>'expectedRevision')::integer THEN RAISE EXCEPTION 'RESOURCE_CONFLICT: 资料已更新，请重新核对'; END IF;
  IF p_action='delete' THEN
   IF entry.key IS NULL THEN RAISE EXCEPTION 'RESOURCE_NOT_FOUND: 条目不存在'; END IF;
   UPDATE public.resource_entries SET deleted=true,revision=revision+1,updated_by=p_actor,updated_at=now()
    WHERE kind=entry.kind AND key=entry.key RETURNING to_jsonb(resource_entries.*) INTO result;
  ELSE
   IF jsonb_typeof(p_input->'data') IS DISTINCT FROM 'object' OR length(coalesce(p_input->'data'->>'name',p_input->'data'->>'n','')) NOT BETWEEN 1 AND 160
   THEN RAISE EXCEPTION 'RESOURCE_INVALID: 请填写名称'; END IF;
   IF p_input->>'kind'='decor' AND ((p_input->>'key') !~ '^[1-9][0-9]{0,9}$' OR (p_input->>'key')::bigint>2147483647
    OR (p_input->'data'->>'record_id')::text IS DISTINCT FROM p_input->>'key') THEN RAISE EXCEPTION 'RESOURCE_INVALID: 家具编号不一致'; END IF;
   INSERT INTO public.resource_entries(kind,key,data,revision,updated_by)
    VALUES(p_input->>'kind',p_input->>'key',p_input->'data',1,p_actor)
    ON CONFLICT(kind,key) DO UPDATE SET data=excluded.data,revision=public.resource_entries.revision+1,deleted=false,updated_by=p_actor,updated_at=now()
    RETURNING to_jsonb(resource_entries.*) INTO result;
   DELETE FROM public.resource_bindings WHERE scope='draft' AND kind=p_input->>'kind' AND key=p_input->>'key';
   FOR binding IN SELECT value FROM jsonb_array_elements(coalesce(p_input->'bindings','[]')) LOOP
    IF binding->>'objectId' IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.resource_objects WHERE id=binding->>'objectId' AND status='ready')
    THEN RAISE EXCEPTION 'RESOURCE_INVALID: 绑定文件尚未就绪或正在清理'; END IF;
    INSERT INTO public.resource_bindings(scope,kind,key,slot,object_id,options)
     VALUES('draft',p_input->>'kind',p_input->>'key',binding->>'slot',binding->>'objectId',coalesce(binding->'options','{}'));
   END LOOP;
  END IF;
  UPDATE public.resource_state SET draft_revision=draft_revision+1 WHERE singleton;
 ELSIF p_action='publish' THEN
  request_key=p_input->>'idempotencyKey';
  IF length(coalesce(request_key,'')) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'RESOURCE_INVALID: 发布请求标识无效'; END IF;
  SELECT to_jsonb(r) INTO result FROM public.resource_releases r WHERE idempotency_key=request_key;
  IF result IS NOT NULL THEN
   IF result->'request' IS DISTINCT FROM p_input THEN RAISE EXCEPTION 'RESOURCE_CONFLICT: 同一发布标识的内容不同'; END IF;
   RETURN result;
  END IF;
  IF active IS DISTINCT FROM (p_input->>'baseRelease')::uuid THEN RAISE EXCEPTION 'RESOURCE_CONFLICT: 活动版本已变化'; END IF;
  IF (p_input->>'expectedDraftRevision')::integer IS DISTINCT FROM (SELECT draft_revision FROM public.resource_state WHERE singleton)
  THEN RAISE EXCEPTION 'RESOURCE_CONFLICT: 资源准备期间草稿已变化，请重新预览'; END IF;
  IF p_input->>'objectsReady' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'RESOURCE_INVALID: 资源尚未准备'; END IF;
  IF EXISTS(SELECT 1 FROM public.resource_bindings b JOIN public.resource_objects o ON o.id=b.object_id WHERE b.scope='draft' AND o.status<>'ready')
  THEN RAISE EXCEPTION 'RESOURCE_INVALID: 存在未完成处理的文件'; END IF;
  v_id=coalesce((p_input->>'releaseId')::uuid,gen_random_uuid());
  snapshot=jsonb_build_object('managed',true,'id',v_id,
   'entries',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY kind,key) FROM public.resource_entries e),'[]'),
   'bindings',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',kind,'key',key,'slot',slot,'objectId',object_id,'options',options)) FROM public.resource_bindings WHERE scope='draft'),'[]'),
   'objects',coalesce((SELECT jsonb_agg(to_jsonb(o)) FROM public.resource_objects o WHERE EXISTS(SELECT 1 FROM public.resource_bindings b WHERE b.scope='draft' AND b.object_id=o.id)),'[]'));
  INSERT INTO public.resource_releases(id,base_id,idempotency_key,request,snapshot,created_by)
   VALUES(v_id,active,request_key,p_input,snapshot,p_actor) RETURNING to_jsonb(resource_releases.*) INTO result;
  INSERT INTO public.resource_bindings SELECT v_id::text,kind,key,slot,object_id,options FROM public.resource_bindings WHERE scope='draft';
  UPDATE public.resource_entries SET published_revision=revision;
 ELSIF p_action='rollback' THEN
  IF active IS DISTINCT FROM (p_input->>'baseRelease')::uuid THEN RAISE EXCEPTION 'RESOURCE_CONFLICT: 活动版本已变化'; END IF;
  v_id=(p_input->>'targetRelease')::uuid;
  SELECT r.snapshot INTO snapshot FROM public.resource_releases r WHERE id=v_id;
  IF snapshot IS NULL THEN RAISE EXCEPTION 'RESOURCE_NOT_FOUND: 回退版本不存在'; END IF;
  UPDATE public.resource_entries SET deleted=true,revision=revision+1,published_revision=revision+1,updated_by=p_actor,updated_at=now();
  FOR item IN SELECT value FROM jsonb_array_elements(snapshot->'entries') LOOP
   INSERT INTO public.resource_entries(kind,key,data,revision,published_revision,deleted,updated_by)
    VALUES(item->>'kind',item->>'key',item->'data',1,1,(item->>'deleted')::boolean,p_actor)
    ON CONFLICT(kind,key) DO UPDATE SET data=excluded.data,deleted=excluded.deleted;
  END LOOP;
  DELETE FROM public.resource_bindings WHERE scope='draft';
  INSERT INTO public.resource_bindings SELECT 'draft',kind,key,slot,object_id,options FROM public.resource_bindings WHERE scope=v_id::text;
  result=jsonb_build_object('id',v_id);
 ELSIF p_action='references' OR p_action='cleanup' OR p_action='cleanup-finish' THEN
  SELECT count(DISTINCT scope) INTO references_count FROM public.resource_bindings WHERE object_id=p_input->>'objectId';
  SELECT array_agg(DISTINCT key::integer) INTO records FROM public.resource_bindings WHERE kind='decor' AND object_id=p_input->>'objectId';
  IF to_regclass('public.decor_plan_items') IS NOT NULL THEN EXECUTE 'SELECT count(*) FROM public.decor_plan_items WHERE record_id=ANY($1)' INTO plan_count USING records; END IF;
  IF to_regclass('public.housing_builds') IS NOT NULL THEN EXECUTE 'SELECT count(*) FROM public.housing_builds b WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(b.furniture_items) x WHERE (x->>''record_id'')::integer=ANY($1))' INTO work_count USING records; END IF;
  IF to_regclass('public.decor_item_likes') IS NOT NULL THEN EXECUTE 'SELECT count(*) FROM public.decor_item_likes WHERE record_id=ANY($1)' INTO like_count USING records; END IF;
  IF to_regclass('public.decor_item_views') IS NOT NULL THEN EXECUTE 'SELECT count(*) FROM public.decor_item_views WHERE record_id=ANY($1)' INTO view_count USING records; END IF;
  result=jsonb_build_object('releases',(SELECT count(DISTINCT scope) FROM public.resource_bindings WHERE scope<>'draft' AND object_id=p_input->>'objectId'),'bindings',references_count,
   'fixed',EXISTS(SELECT 1 FROM public.resource_objects WHERE id=p_input->>'objectId' AND storage_key LIKE 'legacy/%'),'plans',plan_count,'works',work_count,'likes',like_count,'views',view_count);
  IF p_action='references' THEN RETURN result; END IF;
  IF references_count>0 OR EXISTS(SELECT 1 FROM public.resource_objects WHERE id=p_input->>'objectId' AND storage_key LIKE 'legacy/%')
   THEN RAISE EXCEPTION 'RESOURCE_REFERENCED: 文件仍被草稿、版本或固定恢复清单引用'; END IF;
  IF p_action='cleanup' THEN
   UPDATE public.resource_objects SET status='deleting' WHERE id=p_input->>'objectId' RETURNING to_jsonb(resource_objects.*) INTO result;
  ELSE
   DELETE FROM public.resource_objects WHERE id=p_input->>'objectId' AND status='deleting' RETURNING to_jsonb(resource_objects.*) INTO result;
  END IF;
 ELSE RAISE EXCEPTION 'RESOURCE_INVALID: 未知资源操作';
 END IF;

 IF p_action IN('publish','rollback') THEN
  -- 维护兼容家具主记录：只在同一激活事务更新，绝不DELETE用户引用的主键。
  previous_write_mode=current_setting('wb.resource_publish',true);
  PERFORM set_config('wb.resource_publish','on',true);
  UPDATE public.decor_catalog c SET resource_archived=true WHERE EXISTS(
   SELECT 1 FROM public.resource_entries e WHERE e.kind='decor' AND e.key=c.record_id::text)
   AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'entries') e WHERE e->>'kind'='decor' AND e->>'key'=c.record_id::text);
  SELECT string_agg(format('%I=EXCLUDED.%I',attname,attname),',') INTO assignments
   FROM pg_attribute WHERE attrelid='public.decor_catalog'::regclass AND attnum>0 AND NOT attisdropped AND attname<>'record_id';
  FOR item IN SELECT value FROM jsonb_array_elements(snapshot->'entries') WHERE value->>'kind'='decor' LOOP
   row_data=item->'data'||jsonb_build_object('resource_archived',(item->>'deleted')::boolean);
   EXECUTE format('INSERT INTO public.decor_catalog SELECT (jsonb_populate_record(NULL::public.decor_catalog,$1)).* ON CONFLICT(record_id) DO UPDATE SET %s',assignments) USING row_data;
  END LOOP;
  UPDATE public.resource_state SET active_id=v_id,revision=revision+1,draft_revision=draft_revision+CASE WHEN p_action='rollback' THEN 1 ELSE 0 END WHERE singleton;
  PERFORM set_config('wb.resource_publish',coalesce(previous_write_mode,''),true);
 END IF;
 INSERT INTO public.resource_audit(actor,action,subject,detail) VALUES(p_actor,p_action,coalesce(p_input->>'key',p_input->>'objectId'),jsonb_build_object('fromRelease',active,'release',v_id,'result','applied'));
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.resource_public_catalog(p_release uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH selected AS (
  SELECT r.snapshot FROM public.resource_releases r WHERE id=coalesce(p_release,(SELECT active_id FROM public.resource_state WHERE singleton))
 )
 SELECT coalesce((SELECT snapshot||jsonb_build_object('generation',(SELECT revision FROM public.resource_state WHERE singleton),'entries',coalesce((
  SELECT jsonb_agg(item) FROM (
   SELECT jsonb_build_object('kind',e->'kind','key',e->'key','data',e->'data','deleted',e->'deleted') AS item
   FROM jsonb_array_elements(snapshot->'entries') e
   UNION ALL SELECT jsonb_build_object('kind','decor','key',c.record_id::text,'data',to_jsonb(c)-'resource_archived','deleted',true)
   FROM public.decor_catalog c WHERE c.resource_archived AND NOT EXISTS(
    SELECT 1 FROM jsonb_array_elements(snapshot->'entries') e WHERE e->>'kind'='decor' AND e->>'key'=c.record_id::text)
  ) history),'[]')) FROM selected),'{"managed":false}'::jsonb)
$$;
REVOKE ALL ON FUNCTION public.resource_command(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resource_command(uuid,text,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.resource_public_catalog(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resource_public_catalog(uuid) TO anon,authenticated,service_role;
-- 后台接管后只经受控发布函数维护资料；服务端通用代理仍不得开放资源表任意写。
DROP POLICY IF EXISTS master_write ON public.decor_catalog;
-- 接管后旧service_role采集器同样不能直写生效表，防止出现第二个真源。
CREATE OR REPLACE FUNCTION public.resource_guard_catalog_writes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(221,1);
 IF EXISTS(SELECT 1 FROM public.resource_state WHERE singleton AND active_id IS NOT NULL)
  AND current_setting('wb.resource_publish',true) IS DISTINCT FROM 'on'
 THEN RAISE EXCEPTION '资源后台已接管，请保存草稿并发布；禁止直接改写家具主表'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.resource_guard_catalog_writes() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS resource_catalog_write_guard ON public.decor_catalog;
CREATE TRIGGER resource_catalog_write_guard BEFORE INSERT OR UPDATE OR DELETE ON public.decor_catalog FOR EACH ROW EXECUTE FUNCTION public.resource_guard_catalog_writes();
-- 新作品不能选择下架家具；既有作品允许保留并调整历史用量。
CREATE OR REPLACE FUNCTION public.resource_guard_housing_furniture()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prior jsonb:='[]';
BEGIN
 IF TG_OP='UPDATE' THEN prior=OLD.furniture_items; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.furniture_items) item
  JOIN public.decor_catalog c ON c.record_id=(item->>'record_id')::integer
  WHERE c.resource_archived AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(prior) old_item WHERE old_item->>'record_id'=item->>'record_id'))
 THEN RAISE EXCEPTION '家具已从图鉴移除，请重新选择；已有清单中的历史家具可以保留'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.resource_guard_housing_furniture() FROM PUBLIC,anon,authenticated,service_role;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='housing_builds' AND column_name='furniture_items') THEN
  DROP TRIGGER IF EXISTS resource_housing_furniture_guard ON public.housing_builds;
  CREATE TRIGGER resource_housing_furniture_guard BEFORE INSERT OR UPDATE OF furniture_items ON public.housing_builds FOR EACH ROW EXECUTE FUNCTION public.resource_guard_housing_furniture();
 END IF;
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
