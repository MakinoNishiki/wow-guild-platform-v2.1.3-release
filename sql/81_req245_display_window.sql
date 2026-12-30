-- REQ-245 · 多条首页公告和独立展示时间。依赖 77、78、79。保留原 urgent_until_ms 的读写与幂等记录。
-- 普通、重点、紧急可独立设置展示截止。只有重点、紧急可选已读仍展示，且必须明确截止。
BEGIN;
ALTER TABLE public.portal_updates
  ADD COLUMN IF NOT EXISTS display_start_ms bigint,
  ADD COLUMN IF NOT EXISTS display_until_ms bigint,
  ADD COLUMN IF NOT EXISTS persist boolean NOT NULL DEFAULT false;
ALTER TABLE public.portal_updates
  DROP CONSTRAINT IF EXISTS portal_updates_display_window_check,
  ADD CONSTRAINT portal_updates_display_window_check CHECK (
    (display_start_ms IS NULL OR (status='draft' AND display_start_ms BETWEEN 1 AND 253402271999999))
    AND (display_until_ms IS NULL OR (urgent_until_ms IS NULL AND display_until_ms > at_ms
      AND display_until_ms <= 253402271999999))
    AND (display_start_ms IS NULL OR coalesce(display_until_ms,urgent_until_ms) IS NULL
      OR coalesce(display_until_ms,urgent_until_ms) > display_start_ms)
    AND (NOT persist OR (level IN ('S','A') AND display_until_ms IS NOT NULL))
  );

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
  ) || CASE
      WHEN urgent_until_ms IS NOT NULL THEN jsonb_build_object('urgentUntil',urgent_until_ms)
      WHEN display_until_ms IS NOT NULL THEN jsonb_build_object('displayUntil',display_until_ms,'persist',persist)
      ELSE '{}'::jsonb END
    || CASE WHEN p_admin AND display_start_ms IS NOT NULL THEN jsonb_build_object('displayStart',display_start_ms)
            ELSE '{}'::jsonb END
    ORDER BY CASE WHEN p_admin THEN 0 ELSE CASE
      WHEN urgent_until_ms > now_ms OR (persist AND level='S' AND display_until_ms > now_ms) THEN 2
      WHEN persist AND level='A' AND display_until_ms > now_ms THEN 1
      ELSE 0 END END DESC,at_ms DESC,updated_at DESC,id)
  INTO items
  FROM public.portal_updates
  WHERE p_admin OR (status='published' AND at_ms <= now_ms);
  IF p_admin THEN RETURN jsonb_build_object('rows',coalesce(items,'[]'::jsonb),'now',now_ms); END IF;
  -- Archive order prioritizes pinned articles. Match the active query's tie breaker.
  RETURN jsonb_build_object('rows',coalesce(items,'[]'::jsonb),'now',now_ms,
    'latestId',(SELECT id FROM public.portal_updates WHERE status='published' AND at_ms <= now_ms
                ORDER BY at_ms DESC,updated_at DESC,id LIMIT 1),
    'nextAt',(SELECT min(at_ms) FROM public.portal_updates WHERE status='published' AND at_ms > now_ms));
END $$;

-- 旧首页和顶栏仍只取一条，不读正文、历史记录或文章目标。
-- 有效的常驻紧急优先于常驻重点。先选一条，再判断到期，避免重新展示更早的普通提醒。
CREATE OR REPLACE FUNCTION public.portal_updates_lead()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH t AS (SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms)
  SELECT jsonb_build_object('now',t.ms,'rows',coalesce((
    SELECT jsonb_build_array(jsonb_build_object('id',id,'revision',revision,'state','live',
      'at',at_ms,'title',title,'level',level) ||
      CASE
      WHEN urgent_until_ms IS NOT NULL THEN jsonb_build_object('urgentUntil',urgent_until_ms)
      WHEN display_until_ms IS NOT NULL THEN jsonb_build_object('displayUntil',display_until_ms,'persist',persist)
      ELSE '{}'::jsonb END)
    FROM (
      SELECT id,revision,at_ms,title,level,urgent_until_ms,display_until_ms,persist
      FROM public.portal_updates WHERE status='published' AND at_ms <= t.ms
      ORDER BY CASE
        WHEN urgent_until_ms > t.ms OR (persist AND level='S' AND display_until_ms > t.ms) THEN 2
        WHEN persist AND level='A' AND display_until_ms > t.ms THEN 1
        ELSE 0 END DESC,at_ms DESC,updated_at DESC,id LIMIT 1
    ) AS latest
    WHERE coalesce(urgent_until_ms,display_until_ms) IS NULL OR coalesce(urgent_until_ms,display_until_ms) > t.ms
  ),'[]'::jsonb)) FROM t;
$$;

CREATE OR REPLACE FUNCTION public.portal_updates_public()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.portal_update_snapshot(false);
$$;

-- 新首页允许多个有效期同时存在。先按全部已发布记录确定最近一条，再过滤截止时间。
-- 未设置截止的历史公告不能因为后发公告到期再次触发提醒。阅读状态由浏览器按修订号处理。
CREATE OR REPLACE FUNCTION public.portal_updates_active()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH t AS (SELECT floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms),
  issued AS (
    SELECT id,revision,at_ms,title,level,urgent_until_ms,display_until_ms,persist,
      row_number() OVER (ORDER BY at_ms DESC,updated_at DESC,id) AS position
    FROM public.portal_updates,t WHERE status='published' AND at_ms <= t.ms
  )
  SELECT jsonb_build_object('now',t.ms,'rows',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',id,'revision',revision,'state','live',
      'at',at_ms,'title',title,'level',level) ||
      CASE
        WHEN urgent_until_ms IS NOT NULL THEN jsonb_build_object('urgentUntil',urgent_until_ms)
        WHEN display_until_ms IS NOT NULL THEN jsonb_build_object('displayUntil',display_until_ms,'persist',persist)
        ELSE '{}'::jsonb END
      ORDER BY CASE level WHEN 'S' THEN 1 WHEN 'A' THEN 2 ELSE 3 END,position)
    FROM issued
    WHERE coalesce(urgent_until_ms,display_until_ms) > t.ms
      OR (position=1 AND urgent_until_ms IS NULL AND display_until_ms IS NULL)
  ),'[]'::jsonb),
  'nextAt',(SELECT min(at_ms) FROM public.portal_updates WHERE status='published' AND at_ms > t.ms)) FROM t;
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
  until_ms bigint;
  planned_ms bigint;
  expires_ms bigint;
  keep_visible boolean := false;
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
      display_start_ms=CASE WHEN p_action='cancel' AND at_ms <= 253402271999999 THEN at_ms END,
      at_ms=CASE WHEN p_action='cancel' THEN 0 ELSE at_ms END,updated_at=clock_timestamp()
    WHERE id=uid;
  ELSIF old_row.status='published' THEN
    RAISE EXCEPTION 'UPDATE_CONFLICT';
  ELSIF p_action='delete' THEN
    DELETE FROM public.portal_updates WHERE id=uid;
  ELSE
    -- 旧标签页不认识新版时段，不能把已保存的时间或读后设置静默清空。
    -- 在幂等回执检查之后执行，允许新版明确地清空时间，兼容没有新字段的存量稿。
    IF (old_row.display_start_ms IS NOT NULL OR old_row.display_until_ms IS NOT NULL)
       AND p_input->'windowVersion' IS DISTINCT FROM '1'::jsonb THEN
      RAISE EXCEPTION 'UPDATE_CONFLICT';
    END IF;
    publish_ms := CASE p_action WHEN 'publish' THEN now_ms WHEN 'schedule' THEN (p_input->>'at')::bigint ELSE 0 END;
    IF p_action='schedule' AND (publish_ms IS NULL OR publish_ms <= now_ms OR publish_ms > 253402300799999) THEN
      RAISE EXCEPTION 'UPDATE_TIME';
    END IF;
    -- 在幂等重试和排期检查之后，用本事务同一次数据库时钟判断实际发布时间。
    IF p_action='save' AND p_input ? 'displayStart' THEN
      IF jsonb_typeof(p_input->'displayStart') IS DISTINCT FROM 'number'
         OR (p_input->>'displayStart') !~ '^[1-9][0-9]{0,14}$' THEN
        RAISE EXCEPTION 'UPDATE_INVALID';
      END IF;
      planned_ms := (p_input->>'displayStart')::bigint;
      IF planned_ms <= now_ms OR planned_ms > 253402271999999 THEN RAISE EXCEPTION 'UPDATE_TIME'; END IF;
    END IF;
    IF p_input ? 'urgentUntil' THEN
      IF p_input ? 'displayUntil' OR p_input ? 'persist' THEN RAISE EXCEPTION 'UPDATE_INVALID'; END IF;
      IF p_input->>'level' IS DISTINCT FROM 'S' OR jsonb_typeof(p_input->'urgentUntil') IS DISTINCT FROM 'number'
         OR (p_input->>'urgentUntil') !~ '^[1-9][0-9]{0,14}$' THEN
        RAISE EXCEPTION 'UPDATE_INVALID';
      END IF;
      until_ms := (p_input->>'urgentUntil')::bigint;
      IF until_ms <= greatest(publish_ms,now_ms,planned_ms) OR until_ms > 253402271999999 THEN
        RAISE EXCEPTION 'UPDATE_URGENT_UNTIL';
      END IF;
    END IF;
    IF p_input ? 'displayUntil' THEN
      IF jsonb_typeof(p_input->'displayUntil') IS DISTINCT FROM 'number'
         OR (p_input->>'displayUntil') !~ '^[1-9][0-9]{0,14}$' THEN
        RAISE EXCEPTION 'UPDATE_INVALID';
      END IF;
      expires_ms := (p_input->>'displayUntil')::bigint;
      IF expires_ms <= greatest(publish_ms,now_ms,planned_ms) OR expires_ms > 253402271999999 THEN
        RAISE EXCEPTION 'UPDATE_DISPLAY_UNTIL';
      END IF;
    END IF;
    IF p_input ? 'persist' THEN
      IF jsonb_typeof(p_input->'persist') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'UPDATE_INVALID'; END IF;
      keep_visible := (p_input->>'persist')::boolean;
      IF keep_visible AND (expires_ms IS NULL OR p_input->>'level' NOT IN ('A','S')) THEN
        RAISE EXCEPTION 'UPDATE_INVALID';
      END IF;
    END IF;
    IF jsonb_typeof(p_input->'refs') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'UPDATE_INVALID'; END IF;
    reference_ids := ARRAY(SELECT jsonb_array_elements_text(p_input->'refs'));
    IF cardinality(reference_ids) <> (SELECT count(DISTINCT ref) FROM unnest(reference_ids) AS ref) THEN
      RAISE EXCEPTION 'UPDATE_INVALID';
    END IF;
    INSERT INTO public.portal_updates (id,revision,title,body,art,level,target,refs,status,at_ms,urgent_until_ms,
      display_start_ms,display_until_ms,persist)
      VALUES (uid,rev+1,p_input->>'title',p_input->>'body',(p_input->>'art')::integer,p_input->>'level',
        p_input->>'target',reference_ids,CASE WHEN p_action='save' THEN 'draft' ELSE 'published' END,publish_ms,until_ms,
        planned_ms,expires_ms,keep_visible)
    ON CONFLICT (id) DO UPDATE SET revision=excluded.revision,title=excluded.title,body=excluded.body,
      art=excluded.art,level=excluded.level,target=excluded.target,refs=excluded.refs,status=excluded.status,
      at_ms=excluded.at_ms,urgent_until_ms=excluded.urgent_until_ms,
      display_start_ms=excluded.display_start_ms,display_until_ms=excluded.display_until_ms,
      persist=excluded.persist,updated_at=clock_timestamp();
  END IF;
  INSERT INTO public.portal_update_receipts(request_id,update_id,actor,action,fingerprint)
    VALUES (rid,uid,p_actor,p_action,digest);
  RETURN public.portal_update_snapshot(true);
EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range OR check_violation OR not_null_violation THEN
  RAISE EXCEPTION 'UPDATE_INVALID';
END $$;

REVOKE ALL ON FUNCTION public.portal_update_snapshot(boolean), public.portal_updates_public(), public.portal_updates_lead(), public.portal_updates_active(),
  public.portal_update_command(uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.portal_updates_public(), public.portal_updates_lead(), public.portal_updates_active(), public.portal_update_command(uuid,text,jsonb) TO service_role;
COMMIT;
