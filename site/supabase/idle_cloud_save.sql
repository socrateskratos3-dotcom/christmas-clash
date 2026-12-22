-- =====================================================================
-- Idle RPG cloud save: one save per account, so PC and phone share the same progress.
-- Run once in Supabase > SQL Editor. Safe to run more than once. Only adds new objects;
-- it does not touch the fighting game, idle_teams or any existing data.
-- =====================================================================

create table if not exists public.idle_saves (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  save       jsonb not null,
  rev        bigint not null default 1,
  updated_at timestamptz not null default now(),
  prev_save  jsonb          -- the save that was last replaced on purpose (kept as a safety net)
);
-- Players reach the table only through the two functions below.
alter table public.idle_saves enable row level security;
revoke all on public.idle_saves from public, anon, authenticated;

-- Returns the caller's save. The save itself is left out when the caller already has revision p_rev.
create or replace function public.idle_load_save(p_rev bigint default 0)
returns json language plpgsql security definer set search_path = public as $$
declare o public.idle_saves;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  select * into o from public.idle_saves where user_id = auth.uid();
  if not found then return json_build_object('ok', true, 'rev', 0); end if;
  return json_build_object('ok', true, 'rev', o.rev, 'updated_at', o.updated_at,
    'save', case when o.rev = p_rev then null else o.save end);
end $$;

-- Stores the caller's save if p_rev is still the current revision. Otherwise answers 'conflict', and the game
-- loads the newer save or asks the player. p_force replaces it anyway and keeps the old one in prev_save.
create or replace function public.idle_store_save(p_save jsonb, p_rev bigint, p_force boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare r bigint;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  if p_save is null or jsonb_typeof(p_save) <> 'object' or jsonb_typeof(p_save->'party') is distinct from 'array'
     or jsonb_typeof(p_save->'items') is distinct from 'array' then
    return json_build_object('ok', false, 'error', 'bad_save');
  end if;
  if length(p_save::text) > 2000000 then return json_build_object('ok', false, 'error', 'too_big'); end if;
  if p_force then
    insert into public.idle_saves as s (user_id, save) values (auth.uid(), p_save)
    on conflict (user_id) do update
      set prev_save = s.save, save = excluded.save, rev = s.rev + 1, updated_at = now()
    returning s.rev into r;
  else
    update public.idle_saves set save = p_save, rev = rev + 1, updated_at = now()
      where user_id = auth.uid() and rev = p_rev returning rev into r;
    if r is null and p_rev = 0 then
      insert into public.idle_saves (user_id, save) values (auth.uid(), p_save)
      on conflict (user_id) do nothing returning rev into r;
    end if;
  end if;
  if r is null then return json_build_object('ok', false, 'error', 'conflict'); end if;
  return json_build_object('ok', true, 'rev', r);
end $$;

revoke execute on function public.idle_load_save(bigint) from public, anon;
revoke execute on function public.idle_store_save(jsonb, bigint, boolean) from public, anon;
grant execute on function public.idle_load_save(bigint) to authenticated;
grant execute on function public.idle_store_save(jsonb, bigint, boolean) to authenticated;
