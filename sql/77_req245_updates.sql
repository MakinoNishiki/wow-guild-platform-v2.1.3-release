-- REQ-245 管家更新。后台命令独立于代码更新日志，只记录站内公告，不触发外部推送。
-- 可重复执行，保留已有公告、修订号和幂等记录。回退应用时保留本迁移的数据。
BEGIN;

CREATE TABLE IF NOT EXISTS public.portal_updates (
  id uuid PRIMARY KEY,
  revision integer NOT NULL CHECK (revision > 0),
  title text NOT NULL CHECK (char_length(btrim(title)) > 0 AND char_length(title) <= 40),
  body text NOT NULL CHECK (char_length(btrim(body)) > 0 AND char_length(body) <= 180),
  art integer NOT NULL CHECK (art IN (71,251,269)),
  level text NOT NULL CHECK (level IN ('B','A','S')),
  target text NOT NULL CHECK (char_length(target) <= 160),
  refs text[] NOT NULL CHECK (cardinality(refs) <= 5),
  status text NOT NULL CHECK (status IN ('draft','published','held')),
  at_ms bigint NOT NULL CHECK (at_ms BETWEEN 0 AND 253402300799999),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (status <> 'published' OR (char_length(btrim(target)) > 0 AND at_ms > 0))
);

-- 只留操作凭据与请求摘要，删除后不在此处保留文案。禁止复用已删除的公告编号。
CREATE TABLE IF NOT EXISTS public.portal_update_receipts (
  request_id uuid PRIMARY KEY,
  update_id uuid NOT NULL,
  actor uuid NOT NULL,
  action text NOT NULL,
  fingerprint bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS portal_update_receipts_notice ON public.portal_update_receipts (update_id);

ALTER TABLE public.portal_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_update_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portal_updates, public.portal_update_receipts FROM PUBLIC,anon,authenticated,service_role;

-- 预约由数据库时钟决定。一次快照只取一次时间，未到点的内容不进入公开结果。
CREATE OR REPLACE FUNCTION public.portal_update_snapshot(p_admin boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  now_ms bigint := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  items jsonb;
BEGIN
  SELECT jsonb_agg(jsonb_build_object(
    'id',id,'revision',revision,'title',title,'body',body,'level',level,'art',art,
    'target',target,'refs',refs,'at',at_ms,
    'state',CASE WHEN status <> 'published' THEN status WHEN at_ms <= now_ms THEN 'live' ELSE 'later' END
  ) ORDER BY at_ms DESC,updated_at DESC,id)
  INTO items
  FROM public.portal_updates
  WHERE p_admin OR (status='published' AND at_ms <= now_ms);
  RETURN jsonb_build_object('rows',coalesce(items,'[]'::jsonb),'now',now_ms);
END $$;

-- 首页和顶栏只取本期的一行，不读正文、历史记录或文章目标。
CREATE INDEX IF NOT EXISTS portal_updates_recent ON public.portal_updates(at_ms DESC,updated_at DESC,id)
  WHERE status='published';
CREATE OR REPLACE FUNCTION public.portal_updates_lead()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH t AS (SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms)
  SELECT jsonb_build_object('now',t.ms,'rows',coalesce((
    SELECT jsonb_build_array(jsonb_build_object('id',id,'revision',revision,'state','live',
      'at',at_ms,'title',title,'level',level))
    FROM public.portal_updates WHERE status='published' AND at_ms <= t.ms
    ORDER BY at_ms DESC,updated_at DESC,id LIMIT 1
  ),'[]'::jsonb)) FROM t;
$$;

CREATE OR REPLACE FUNCTION public.portal_updates_public()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.portal_update_snapshot(false);
$$;

CREATE OR REPLACE FUNCTION public.portal_update_command(p_actor uuid,p_action text,p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  rid uuid;
  uid uuid;
  rev integer;
  digest bytea;
  now_ms bigint;
  publish_ms bigint;
  history public.portal_update_receipts;
  old_row public.portal_updates;
  reference_ids text[];
BEGIN
  IF (SELECT raw_app_meta_data->>'role' FROM auth.users WHERE id=p_actor) IS DISTINCT FROM 'superadmin' THEN
    RAISE EXCEPTION 'UPDATE_FORBIDDEN';
  END IF;
  IF p_action = 'state' THEN RETURN public.portal_update_snapshot(true); END IF;
  IF p_action IS NULL OR p_action NOT IN ('save','publish','schedule','cancel','withdraw','delete')
    OR jsonb_typeof(p_input) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'UPDATE_INVALID'; END IF;
  rid := (p_input->>'requestId')::uuid;
  uid := (p_input->>'id')::uuid;
  rev := (p_input->>'expectedRevision')::integer;
  IF rid IS NULL OR uid IS NULL OR rev IS NULL OR rev < 0 THEN RAISE EXCEPTION 'UPDATE_INVALID'; END IF;
  digest := sha256(convert_to(p_input::text,'UTF8'));

  -- 低频管理命令串行执行，普通读取不中断。重试检查优先于状态、修订号和预约时间检查。
  LOCK TABLE public.portal_updates IN SHARE ROW EXCLUSIVE MODE;
  SELECT * INTO history FROM public.portal_update_receipts WHERE request_id=rid;
  IF FOUND THEN
    IF history.actor <> p_actor OR history.action <> p_action OR history.fingerprint <> digest THEN
      RAISE EXCEPTION 'UPDATE_CONFLICT';
    END IF;
    RETURN public.portal_update_snapshot(true);
  END IF;
  SELECT * INTO old_row FROM public.portal_updates WHERE id=uid;
  IF NOT FOUND THEN
    IF rev <> 0 OR p_action NOT IN ('save','publish','schedule')
      OR EXISTS (SELECT FROM public.portal_update_receipts WHERE update_id=uid) THEN
      RAISE EXCEPTION 'UPDATE_NOT_FOUND';
    END IF;
  ELSIF old_row.revision <> rev THEN
    RAISE EXCEPTION 'UPDATE_CONFLICT';
  END IF;

  now_ms := floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint;
  IF p_action IN ('cancel','withdraw') THEN
    IF old_row.status <> 'published' OR (p_action='cancel') <> (old_row.at_ms > now_ms) THEN
      RAISE EXCEPTION 'UPDATE_CONFLICT';
    END IF;
    UPDATE public.portal_updates SET revision=rev+1,
      status=CASE WHEN p_action='cancel' THEN 'draft' ELSE 'held' END,
      at_ms=CASE WHEN p_action='cancel' THEN 0 ELSE at_ms END,updated_at=clock_timestamp()
    WHERE id=uid;
  ELSIF old_row.status='published' THEN
    RAISE EXCEPTION 'UPDATE_CONFLICT';
  ELSIF p_action='delete' THEN
    DELETE FROM public.portal_updates WHERE id=uid;
  ELSE
    publish_ms := CASE p_action WHEN 'publish' THEN now_ms WHEN 'schedule' THEN (p_input->>'at')::bigint ELSE 0 END;
    IF p_action='schedule' AND (publish_ms IS NULL OR publish_ms <= now_ms OR publish_ms > 253402300799999) THEN
      RAISE EXCEPTION 'UPDATE_TIME';
    END IF;
    IF jsonb_typeof(p_input->'refs') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'UPDATE_INVALID'; END IF;
    reference_ids := ARRAY(SELECT jsonb_array_elements_text(p_input->'refs'));
    IF cardinality(reference_ids) <> (SELECT count(DISTINCT ref) FROM unnest(reference_ids) AS ref) THEN
      RAISE EXCEPTION 'UPDATE_INVALID';
    END IF;
    INSERT INTO public.portal_updates (id,revision,title,body,art,level,target,refs,status,at_ms)
      VALUES (uid,rev+1,p_input->>'title',p_input->>'body',(p_input->>'art')::integer,p_input->>'level',
        p_input->>'target',reference_ids,CASE WHEN p_action='save' THEN 'draft' ELSE 'published' END,publish_ms)
    ON CONFLICT (id) DO UPDATE SET revision=excluded.revision,title=excluded.title,body=excluded.body,
      art=excluded.art,level=excluded.level,target=excluded.target,refs=excluded.refs,status=excluded.status,
      at_ms=excluded.at_ms,updated_at=clock_timestamp();
  END IF;
  INSERT INTO public.portal_update_receipts(request_id,update_id,actor,action,fingerprint)
    VALUES (rid,uid,p_actor,p_action,digest);
  RETURN public.portal_update_snapshot(true);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'UPDATE_INVALID';
END $$;

REVOKE ALL ON FUNCTION public.portal_update_snapshot(boolean), public.portal_updates_public(), public.portal_updates_lead(),
  public.portal_update_command(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.portal_updates_public(), public.portal_updates_lead(), public.portal_update_command(uuid,text,jsonb) TO service_role;
COMMIT;
