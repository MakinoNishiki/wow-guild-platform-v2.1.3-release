-- REQ-226. Apply after 71. Only remove the first-card requirement.
-- Rollback: first use the admin picker to put trial first, then restore the
-- pre-72 portal_command definition from backup. No settings are rewritten here.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $migration$
DECLARE
  fn regprocedure := 'public.portal_command(uuid,text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(fn);
  old_guard text := $old$coalesce(cardinality(cards),0) NOT BETWEEN 2 AND 8 OR cards[1] IS DISTINCT FROM 'trial'$old$;
  new_guard text := 'coalesce(cardinality(cards),0) NOT BETWEEN 2 AND 8';
BEGIN
  IF strpos(definition, $keys$cards <@ ARRAY['trial','fonts','planner','review','drops','token','news','wishlist','ranks']$keys$) = 0
     OR cardinality(string_to_array(definition, new_guard)) <> 2 THEN
    RAISE EXCEPTION 'Unexpected portal_command validation. Check SQL 71.';
  END IF;
  IF strpos(definition, 'cards[1]') = 0 THEN RETURN; END IF;
  IF cardinality(string_to_array(definition, old_guard)) <> 2 THEN
    RAISE EXCEPTION 'Unexpected first-card check in portal_command';
  END IF;
  EXECUTE replace(definition, old_guard, new_guard);
  IF strpos(pg_get_functiondef(fn), 'cards[1]') > 0 THEN
    RAISE EXCEPTION 'First-card check still present';
  END IF;
END;
$migration$;
COMMIT;
