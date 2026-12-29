-- REQ-257 · 首页可选目标分数规划器，依赖 64 → 71 → 72 → 75。
-- 只增加允许保存的键，不改默认卡片、现有顺序、修订号、审计记录或授权。
-- 回退时先在管理页取消该卡，再从备份恢复原 portal_command 定义。
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $migration$
DECLARE
  fn regprocedure := 'public.portal_command(uuid,text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(fn);
  previous text := $old$cards <@ ARRAY['trial','fonts','planner','review','drops','token','news','wishlist','ranks','collection']$old$;
  revised text := $new$cards <@ ARRAY['trial','fonts','planner','review','drops','token','news','wishlist','ranks','collection','keystone']$new$;
BEGIN
  IF strpos(definition, 'cards[1]') > 0
     OR strpos(definition, 'coalesce(cardinality(cards),0) NOT BETWEEN 2 AND 8') = 0
     OR strpos(definition, 'count(DISTINCT k) FROM unnest(cards)') = 0
     OR cardinality(string_to_array(definition, 'cards <@ ARRAY[')) <> 2 THEN
    RAISE EXCEPTION 'Unexpected portal_command validation. Check SQL 71 and 72.';
  END IF;
  IF strpos(definition, revised) > 0 THEN RETURN; END IF;
  IF strpos(definition, previous) = 0 THEN
    RAISE EXCEPTION 'Unexpected portal_command module list. Check SQL 75.';
  END IF;
  EXECUTE replace(definition, previous, revised);
  IF strpos(pg_get_functiondef(fn), revised) = 0 THEN
    RAISE EXCEPTION 'Missing keystone option';
  END IF;
END;
$migration$;
COMMIT;
