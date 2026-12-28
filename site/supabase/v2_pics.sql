-- =====================================================================
-- Christmas Clash V2: profile pictures
-- Paste this whole file into: Supabase dashboard > SQL Editor > New query > Run.
-- It is safe to run more than once. It needs schema.sql and v2_social.sql and changes nothing in them.
-- To stop one player from using photos:
--   update v2_pics set locked = true, pic = null where user_id = (select id from profiles where username = 'name');
-- =====================================================================

-- pic: 'f0' to 'f48' is a fighter, otherwise a small square JPEG as a data address. null = none.
create table if not exists public.v2_pics (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  pic        text check (char_length(pic) <= 40000),
  ver        bigint not null default 1,
  hidden     boolean not null default false,
  locked     boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists v2_pics_new on public.v2_pics (updated_at desc);
create table if not exists public.v2_pic_reports (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  reporter uuid not null references public.profiles(id) on delete cascade,
  primary key (user_id, reporter)
);
-- Nobody can read or write the tables directly, only through the functions below.
alter table public.v2_pics        enable row level security;
alter table public.v2_pic_reports enable row level security;
revoke all on public.v2_pics, public.v2_pic_reports from anon, authenticated;

-- which pictures the caller may see: not hidden, not reported by the caller, not from a blocked player
create or replace function public.v2_pic_ok(p_owner uuid, p_hidden boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select not p_hidden and not exists (select 1 from v2_blocks b where b.user_id = auth.uid() and b.blocked = p_owner)
    and not exists (select 1 from v2_pic_reports r where r.reporter = auth.uid() and r.user_id = p_owner)
$$;

-- Set or remove (null) the caller's own picture.
create or replace function public.v2_pic_set(p_pic text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); old v2_pics; raw bytea; nv bigint;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  perform pg_advisory_xact_lock(hashtextextended('v2_pic' || me::text, 0));
  select * into old from v2_pics where user_id = me;
  if old.updated_at > now() - interval '3 seconds' then return json_build_object('error', 'too_fast'); end if;
  if p_pic is not null and p_pic !~ '^f([0-9]|[1-3][0-9]|4[0-8])$' then
    if old.locked then return json_build_object('error', 'locked'); end if;
    if char_length(p_pic) > 40000 then return json_build_object('error', 'big'); end if;
    if p_pic !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then return json_build_object('error', 'bad'); end if;
    begin raw := decode(substr(p_pic, 24), 'base64'); exception when others then return json_build_object('error', 'bad'); end;
    if length(raw) < 100 or substr(raw, 1, 3) <> '\xffd8ff'::bytea then return json_build_object('error', 'bad'); end if;
  end if;
  insert into v2_pics (user_id, pic) values (me, p_pic)
    on conflict (user_id) do update set pic = excluded.pic, ver = v2_pics.ver + 1, hidden = false, updated_at = now()
    returning ver into nv;
  delete from v2_pic_reports where user_id = me;
  return json_build_object('ok', true, 'v', nv);
end $$;

-- Everyone's picture in short: {"name": "f12"} for a fighter, {"name": 3} for version 3 of a photo.
create or replace function public.v2_pic_list()
returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return json_build_object('error', 'auth'); end if;
  return json_build_object(
    'pics', (select coalesce(json_object_agg(q.username, case when q.pic like 'f%' then to_json(q.pic) else to_json(q.ver) end), '{}'::json)
      from (select p.username, x.pic, x.ver from v2_pics x join profiles p on p.id = x.user_id
            where x.pic is not null and v2_pic_ok(x.user_id, x.hidden) order by x.user_id = auth.uid() desc, x.updated_at desc limit 3000) q),
    'hidden', coalesce((select hidden from v2_pics where user_id = auth.uid()), false));
end $$;

-- The photos of up to 20 players.
create or replace function public.v2_pic_get(p_names text[])
returns json language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return json_build_object('error', 'auth'); end if;
  return (select coalesce(json_object_agg(p.username, json_build_object('v', x.ver, 'd', x.pic)), '{}'::json)
    from v2_pics x join profiles p on p.id = x.user_id
    where p.username = any (p_names[1:20]) and x.pic like 'data:%' and v2_pic_ok(x.user_id, x.hidden));
end $$;

-- A reported photo disappears for the reporter at once, and for everyone after 3 different players reported it.
create or replace function public.v2_pic_report(p_who text)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return false; end if;
  select x.user_id into them from v2_pics x join profiles p on p.id = x.user_id
    where p.username = lower(p_who) and x.pic like 'data:%' for update of x;
  if them is null or them = me then return false; end if;
  insert into v2_pic_reports (user_id, reporter) values (them, me) on conflict do nothing;
  if (select count(*) from v2_pic_reports where user_id = them) >= 3 then update v2_pics set hidden = true where user_id = them; end if;
  return true;
end $$;

revoke execute on function public.v2_pic_ok(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.v2_pic_set(text), public.v2_pic_list(), public.v2_pic_get(text[]), public.v2_pic_report(text) from public, anon;
grant execute on function public.v2_pic_set(text), public.v2_pic_list(), public.v2_pic_get(text[]), public.v2_pic_report(text) to authenticated;
