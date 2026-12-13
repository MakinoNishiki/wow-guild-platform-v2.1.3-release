-- REQ-224: allow one more choice. No change to selected cards, limits, revisions or grants.
-- Preserve deployed portal_command fixes; abort on unexpected definitions.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $migration$
DECLARE
  fn regprocedure := 'public.portal_command(uuid,text,jsonb)'::regprocedure;
  definition text := pg_get_functiondef(fn);
  previous text := $old$cards <@ ARRAY['trial','fonts','planner','drops','token','news','wishlist','ranks']$old$;
  revised text := $new$cards <@ ARRAY['trial','fonts','planner','review','drops','token','news','wishlist','ranks']$new$;
BEGIN
  IF strpos(definition, revised) > 0 THEN RETURN; END IF;
  IF cardinality(string_to_array(definition, previous)) <> 2 THEN
    RAISE EXCEPTION 'Unexpected portal_command module validation';
  END IF;
  EXECUTE replace(definition, previous, revised);
  IF strpos(pg_get_functiondef(fn), revised) = 0 THEN
    RAISE EXCEPTION 'Missing review option';
  END IF;
END;
$migration$;
COMMIT;
