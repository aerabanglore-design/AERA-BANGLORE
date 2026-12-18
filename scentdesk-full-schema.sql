-- Aera Bengaluru (Aera Consumer Products) – full database setup (Supabase / Postgres)
-- Run top to bottom in the Supabase SQL editor on a NEW project.
-- Same as migrations/*.sql in order, plus the first-admin setup code at the end.


-- ====================================================================
-- 20261207152355_scentdesk_core.sql
-- ====================================================================
-- Admin access ------------------------------------------------------------
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
create table public.admin_invites (
  email text primary key,
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table private_setup (id int primary key default 1 check (id = 1), code_hash text not null);
alter table public.admins enable row level security;
alter table public.admin_invites enable row level security;
alter table public.private_setup enable row level security; -- no policies: unreadable via API

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create policy admins_read on public.admins for select to authenticated using (public.is_admin());
create policy admins_delete on public.admins for delete to authenticated using (public.is_admin() and user_id <> auth.uid());
create policy invites_all on public.admin_invites for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- First admin: needs the one-time setup code, only while no admin exists
create or replace function public.claim_first_admin(setup_code text) returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from public.admins) then raise exception 'An admin already exists'; end if;
  if not exists (select 1 from public.private_setup where code_hash = encode(extensions.digest(setup_code, 'sha256'), 'hex')) then
    raise exception 'Wrong setup code';
  end if;
  insert into public.admins(user_id, email) values (auth.uid(), coalesce(auth.jwt()->>'email', ''));
  return true;
end $$;

-- Later admins: an existing admin invites the email; that person signs up and accepts
create or replace function public.accept_invite() returns boolean
language plpgsql security definer set search_path = public as $$
declare e text := lower(coalesce(auth.jwt()->>'email', ''));
begin
  if auth.uid() is null or e = '' then return false; end if;
  if not exists (select 1 from public.admin_invites where lower(email) = e) then return false; end if;
  insert into public.admins(user_id, email) values (auth.uid(), e) on conflict do nothing;
  delete from public.admin_invites where lower(email) = e;
  return true;
end $$;

revoke all on function public.claim_first_admin(text) from public, anon;
revoke all on function public.accept_invite() from public, anon;
grant execute on function public.claim_first_admin(text) to authenticated;
grant execute on function public.accept_invite() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- Business records ----------------------------------------------------------
-- One row per record (customer, bill, payment, job ...). "collection" is the record type.
create table public.records (
  collection text not null,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (collection, id)
);
create index records_updated_idx on public.records(updated_at);
alter table public.records enable row level security;
create policy records_select on public.records for select to authenticated using (public.is_admin());
create policy records_insert on public.records for insert to authenticated with check (public.is_admin());
create policy records_update on public.records for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy records_delete on public.records for delete to authenticated using (public.is_admin());

create or replace function public.touch_record() returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
create trigger records_touch before update on public.records for each row execute function public.touch_record();

-- Every change and deletion is kept, so nothing is ever lost
create table public.records_history (
  hid bigint generated always as identity primary key,
  collection text not null,
  id text not null,
  data jsonb,
  op text not null,
  changed_at timestamptz not null default now(),
  changed_by uuid
);
create index records_history_rec_idx on public.records_history(collection, id, changed_at desc);
alter table public.records_history enable row level security;
create policy history_read on public.records_history for select to authenticated using (public.is_admin());

create or replace function public.log_record() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.records_history(collection, id, data, op, changed_by)
  values (old.collection, old.id, old.data, tg_op, auth.uid());
  return null;
end $$;
create trigger records_log after update or delete on public.records for each row execute function public.log_record();

-- ====================================================================
-- 20261207153604_lock_down_anon.sql
-- ====================================================================
revoke all on public.records, public.records_history, public.admins, public.admin_invites, public.private_setup from anon;
revoke all on public.private_setup from authenticated;
revoke execute on function public.is_admin() from anon, public;
revoke execute on function public.log_record() from anon, authenticated, public;
revoke execute on function public.touch_record() from anon, authenticated, public;

-- ====================================================================
-- 20261207153644_harden_functions.sql
-- ====================================================================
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

-- ====================================================================
-- First-admin setup code (edit YOUR-CODE first)
-- ====================================================================
-- Replace YOUR-CODE with a random code (e.g. SD-7F3A91C2) and give it privately to the first admin.
-- Only its SHA-256 hash is stored. It works once, while no admin exists.
insert into public.private_setup (id, code_hash)
values (1, encode(extensions.digest('YOUR-CODE', 'sha256'), 'hex'))
on conflict (id) do update set code_hash = excluded.code_hash;
