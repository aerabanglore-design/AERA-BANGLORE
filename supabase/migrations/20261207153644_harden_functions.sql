alter function public.touch_record() set search_path = public;

create or replace function public.accept_invite() returns boolean
language plpgsql security definer set search_path = public as $$
declare e text := lower(coalesce(auth.jwt()->>'email', ''));
begin
  if auth.uid() is null or e = '' then return false; end if;
  -- only a confirmed email can take up an invite
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then return false; end if;
  if not exists (select 1 from public.admin_invites where lower(email) = e) then return false; end if;
  insert into public.admins(user_id, email) values (auth.uid(), e) on conflict do nothing;
  delete from public.admin_invites where lower(email) = e;
  return true;
end $$;
revoke all on function public.accept_invite() from public, anon;
grant execute on function public.accept_invite() to authenticated;
