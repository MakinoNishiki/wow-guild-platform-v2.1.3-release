-- REQ-226 · stable moderation ticket numbers, including existing reports.
BEGIN;
LOCK TABLE public.housing_community_reports IN ACCESS EXCLUSIVE MODE;
CREATE SEQUENCE IF NOT EXISTS public.housing_report_ticket_seq AS bigint;
ALTER TABLE public.housing_community_reports ADD COLUMN IF NOT EXISTS ticket_no bigint;
ALTER SEQUENCE public.housing_report_ticket_seq OWNED BY public.housing_community_reports.ticket_no;
WITH missing AS (
  SELECT id, row_number() OVER (ORDER BY created_at, id) AS n
  FROM public.housing_community_reports WHERE ticket_no IS NULL
), previous AS (
  SELECT coalesce(max(ticket_no), 0) AS highest FROM public.housing_community_reports
)
UPDATE public.housing_community_reports r SET ticket_no = previous.highest + missing.n
FROM missing, previous WHERE r.id = missing.id;
SELECT setval('public.housing_report_ticket_seq',
  greatest(last_value, (SELECT max(ticket_no) FROM public.housing_community_reports)),
  is_called OR EXISTS (SELECT 1 FROM public.housing_community_reports))
FROM public.housing_report_ticket_seq;
ALTER TABLE public.housing_community_reports ALTER COLUMN ticket_no SET NOT NULL,
  ALTER COLUMN ticket_no SET DEFAULT nextval('public.housing_report_ticket_seq');
CREATE UNIQUE INDEX IF NOT EXISTS housing_report_ticket_no ON public.housing_community_reports(ticket_no);
REVOKE ALL ON SEQUENCE public.housing_report_ticket_seq FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SEQUENCE public.housing_report_ticket_seq TO service_role;

CREATE OR REPLACE VIEW public.housing_admin_report_tickets WITH (security_barrier = true) AS
SELECT r.id, r.ticket_no, r.work_id, r.comment_id, r.work_title, r.target_text, r.reason,
       r.details, r.status, r.decision, r.note, r.history, r.created_at,
       coalesce(nullif(btrim(u.raw_user_meta_data->>'display_name'), ''),
                '玩家 · ' || right(r.reporter_id::text, 8)) AS reporter_name
FROM public.housing_community_reports r JOIN auth.users u ON u.id = r.reporter_id;
REVOKE ALL ON public.housing_admin_report_tickets FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.housing_admin_report_tickets TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
