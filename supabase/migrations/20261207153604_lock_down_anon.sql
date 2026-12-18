revoke all on public.records, public.records_history, public.admins, public.admin_invites, public.private_setup from anon;
revoke all on public.private_setup from authenticated;
revoke execute on function public.is_admin() from anon, public;
revoke execute on function public.log_record() from anon, authenticated, public;
revoke execute on function public.touch_record() from anon, authenticated, public;
