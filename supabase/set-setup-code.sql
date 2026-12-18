-- Run once in the Supabase SQL editor on a NEW project, after the migrations.
-- Replace YOUR-CODE with a random code (e.g. SD-7F3A91C2) and give it privately to the first admin.
-- Only its SHA-256 hash is stored. It works once, while no admin exists.
insert into public.private_setup (id, code_hash)
values (1, encode(extensions.digest('YOUR-CODE', 'sha256'), 'hex'))
on conflict (id) do update set code_hash = excluded.code_hash;
