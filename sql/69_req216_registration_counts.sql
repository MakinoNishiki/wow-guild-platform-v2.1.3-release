-- Apply after SQL 68. To roll back, switch the server to analytics_overview_channels
-- and drop this wrapper. No account or analytics rows are modified.
begin;

create or replace function public.analytics_overview_registrations(
  p_start timestamptz, p_end timestamptz, p_grain text, p_page text default 'all',
  p_exclude_uid uuid default null, p_current_vid text default null
) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select public.analytics_overview_channels(p_start, p_end, p_grain, p_page, p_exclude_uid, p_current_vid)
      || jsonb_build_object('registrations', jsonb_build_object(
           'total', count(*),
           'new', count(*) filter (where u.created_at >= p_start and u.created_at < p_end)
         ))
  from auth.users as u
  where u.email_confirmed_at is not null
    and u.deleted_at is null
    and u.is_anonymous is not true;
$$;

revoke all on function public.analytics_overview_registrations(timestamptz,timestamptz,text,text,uuid,text)
  from public, anon, authenticated;
grant execute on function public.analytics_overview_registrations(timestamptz,timestamptz,text,text,uuid,text)
  to service_role;
notify pgrst, 'reload schema';
commit;
