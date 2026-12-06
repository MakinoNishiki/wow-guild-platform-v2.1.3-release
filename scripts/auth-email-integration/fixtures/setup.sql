-- 仅在本轮全新隔离库、Auth迁移完成后加载。不是生产迁移，不写真实账号。
\set ON_ERROR_STOP on
-- 原生迁移先创建自己的函数；此时由postgres补充新旧JWT claims读取兼容，不改变原有owner。
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.sub',true),''),
    NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
$$;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
\i /integration-schema.sql

-- 时间夹具只服务测试：模拟sent_at/session年龄，不生成或校验验证码。
CREATE FUNCTION public.req227_age(p_user uuid, p_field text, p_seconds integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog, public AS $$
DECLARE stamp timestamptz := clock_timestamp(); changed integer;
BEGIN
  IF p_seconds < 0 OR p_seconds > 90000 OR NOT EXISTS (
    SELECT 1 FROM auth.users WHERE id=p_user AND email LIKE 'req227-%@example.test'
  ) THEN RAISE EXCEPTION 'isolated fixture target required'; END IF;
  CASE p_field
    WHEN 'confirmation_sent_at' THEN UPDATE auth.users SET confirmation_sent_at=stamp-make_interval(secs=>p_seconds) WHERE id=p_user;
    WHEN 'recovery_sent_at' THEN UPDATE auth.users SET recovery_sent_at=stamp-make_interval(secs=>p_seconds) WHERE id=p_user;
    WHEN 'reauthentication_sent_at' THEN UPDATE auth.users SET reauthentication_sent_at=stamp-make_interval(secs=>p_seconds) WHERE id=p_user;
    WHEN 'session' THEN UPDATE auth.sessions SET created_at=stamp-make_interval(secs=>p_seconds) WHERE user_id=p_user;
    ELSE RAISE EXCEPTION 'unsupported fixture field';
  END CASE;
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed=0 THEN RAISE EXCEPTION 'fixture target missing'; END IF;
  RETURN jsonb_build_object('stamped_at_epoch',extract(epoch FROM stamp),'age_seconds',p_seconds,'rows',changed);
END;
$$;
REVOKE ALL ON FUNCTION public.req227_age(uuid,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.req227_age(uuid,text,integer) TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon,authenticated,service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon,authenticated,service_role;
NOTIFY pgrst,'reload schema';
