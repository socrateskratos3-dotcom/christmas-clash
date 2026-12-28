-- =====================================================================
-- Christmas Clash V2: player list, chat and invites
-- Paste this whole file into: Supabase dashboard > SQL Editor > New query > Run.
-- It is safe to run more than once. It needs schema.sql (accounts) and changes nothing in it.
-- =====================================================================

-- Who has Clash V2 open right now. Separate from public.presence, because the first game writes there too
-- and its players cannot answer a V2 invite.
create table if not exists public.v2_presence (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  status    text not null default 'menu',
  last_seen timestamptz not null default now()
);
-- recipient is null for the group chat
create table if not exists public.v2_chat (
  id         bigint generated always as identity primary key,
  sender     uuid not null references public.profiles(id) on delete cascade,
  recipient  uuid references public.profiles(id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists v2_chat_group on public.v2_chat (id desc) where recipient is null;
create index if not exists v2_chat_to    on public.v2_chat (recipient, id desc) where recipient is not null;
create index if not exists v2_chat_from  on public.v2_chat (sender, id desc);
-- one open invite per sender
create table if not exists public.v2_invites (
  sender     uuid primary key references public.profiles(id) on delete cascade,
  id         bigint generated always as identity,
  recipient  uuid not null references public.profiles(id) on delete cascade,
  mode       text not null check (mode in ('1v1','raid')),
  boss       int  not null default 0 check (boss between 0 and 5),
  room       text not null,
  state      text not null default 'open' check (state in ('open','accepted','declined')),
  created_at timestamptz not null default now()
);
create index if not exists v2_invites_to on public.v2_invites (recipient);
create table if not exists public.v2_blocks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  primary key (user_id, blocked)
);

-- Nobody can read or write the tables directly, only through the functions below.
alter table public.v2_presence enable row level security;
alter table public.v2_chat     enable row level security;
alter table public.v2_invites  enable row level security;
alter table public.v2_blocks   enable row level security;
revoke all on public.v2_presence, public.v2_chat, public.v2_invites, public.v2_blocks from anon, authenticated;

-- One call does it all: says "I am here" and returns what is new.
-- after_id: the newest message the game already has (0 = send the recent history). with_players: also send the player list.
create or replace function public.v2_social(st text default 'menu', after_id bigint default 0, with_players boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); res json;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  if st is null or st not in ('menu','queue','lobby','playing') then st := 'menu'; end if;
  insert into v2_presence (user_id, status, last_seen) values (me, st, now())
    on conflict (user_id) do update set status = excluded.status, last_seen = now();
  select json_build_object(
    'players', case when with_players then (
      select coalesce(json_agg(json_build_object('u', q.username, 'on', q.live, 'st', q.status, 's', q.ago) order by q.live desc, q.ago, q.username), '[]'::json)
      from (select p.username, coalesce(v.last_seen > now() - interval '45 seconds', false) as live, coalesce(v.status, 'menu') as status,
                   extract(epoch from now() - greatest(v.last_seen, o.last_seen, p.created_at))::int as ago
            from profiles p left join v2_presence v on v.user_id = p.id left join presence o on o.user_id = p.id
            where p.id <> me order by live desc, ago limit 1000) q) end,
    -- 30 ids of overlap: a message that was still being saved during the last call is not missed. The game skips repeats.
    'msgs', (
      select coalesce(json_agg(json_build_object('id', m.id, 'f', f.username, 't', t.username, 'x', m.body, 'at', floor(extract(epoch from m.created_at))::bigint) order by m.id), '[]'::json)
      from ((select * from v2_chat where recipient is null and id > after_id - 30 order by id desc limit 60)
            union all (select * from v2_chat where recipient = me and id > after_id - 30 order by id desc limit 100)
            union all (select * from v2_chat where sender = me and recipient is not null and id > after_id - 30 order by id desc limit 100)) m
      join profiles f on f.id = m.sender left join profiles t on t.id = m.recipient
      where not exists (select 1 from v2_blocks b where b.user_id = me and b.blocked = m.sender)),
    'invites', (
      select coalesce(json_agg(json_build_object('id', i.id, 'f', p.username, 'mode', i.mode, 'boss', i.boss, 'room', i.room) order by i.id), '[]'::json)
      from v2_invites i join profiles p on p.id = i.sender join v2_presence v on v.user_id = i.sender
      where i.recipient = me and i.state = 'open' and i.created_at > now() - interval '60 seconds' and v.last_seen > now() - interval '45 seconds'
        and not exists (select 1 from v2_blocks b where b.user_id = me and b.blocked = i.sender)),
    'sent', (select json_build_object('id', i.id, 'state', i.state) from v2_invites i where i.sender = me),
    'blocked', (select coalesce(json_agg(p.username order by p.username), '[]'::json) from v2_blocks b join profiles p on p.id = b.blocked where b.user_id = me)
  ) into res;
  return res;
end $$;

-- dest = null: group chat. Otherwise the username of one player.
create or replace function public.v2_say(dest text, body text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; b text; n int; nid bigint;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  b := left(btrim(regexp_replace(coalesce(body, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 200);
  if b = '' then return json_build_object('error', 'empty'); end if;
  if dest is not null then
    select id into them from profiles where username = lower(dest);
    if them is null or them = me then return json_build_object('error', 'no_player'); end if;
    if exists (select 1 from v2_blocks x where (x.user_id = them and x.blocked = me) or (x.user_id = me and x.blocked = them)) then
      return json_build_object('error', 'blocked'); end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('v2_say' || me::text, 0));
  select count(*) into n from v2_chat c where c.sender = me and c.created_at > now() - interval '30 seconds';
  if n >= 10 or exists (select 1 from v2_chat c where c.sender = me and c.created_at > now() - interval '700 milliseconds') then
    return json_build_object('error', 'too_fast'); end if;
  insert into v2_chat (sender, recipient, body) values (me, them, b) returning id into nid;
  -- old messages go away by themselves
  if nid % 50 = 0 then
    delete from v2_chat c where c.created_at < now() - interval '30 days';
    delete from v2_chat c where c.recipient is null and c.id < (select min(k.id) from (select id from v2_chat where recipient is null order by id desc limit 500) k);
  end if;
  return json_build_object('ok', true, 'id', nid, 'x', b);
end $$;

create or replace function public.v2_invite(dest text, mode text, room text, boss int default 0)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; s text; nid bigint;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  if mode is null or mode not in ('1v1','raid') or room is null or room !~ '^[A-Z0-9]{5}$' or boss is null or boss not between 0 and 5 then
    return json_build_object('error', 'bad'); end if;
  select p.id, v.status into them, s from profiles p join v2_presence v on v.user_id = p.id
    where p.username = lower(dest) and v.last_seen > now() - interval '45 seconds';
  if them is null or them = me then return json_build_object('error', 'offline'); end if;
  if exists (select 1 from v2_blocks x where (x.user_id = them and x.blocked = me) or (x.user_id = me and x.blocked = them)) then
    return json_build_object('error', 'blocked'); end if;
  if s in ('playing','lobby') then return json_build_object('error', 'playing'); end if;
  if exists (select 1 from v2_invites i where i.sender = me and i.created_at > now() - interval '3 seconds') then
    return json_build_object('error', 'too_fast'); end if;
  delete from v2_invites i where i.sender = me;
  insert into v2_invites (sender, recipient, mode, room, boss) values (me, them, mode, room, boss) returning id into nid;
  return json_build_object('ok', true, 'id', nid);
end $$;

-- the invited player answers
create or replace function public.v2_answer(invite_id bigint, yes boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update v2_invites i set state = case when yes then 'accepted' else 'declined' end
    where i.id = invite_id and i.recipient = auth.uid() and i.state = 'open' and i.created_at > now() - interval '75 seconds';
  return found;
end $$;

-- the sender takes the invite back. It is closed, not deleted, so the 3 second limit still counts.
create or replace function public.v2_uninvite()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update v2_invites i set state = 'declined' where i.sender = auth.uid() and i.state = 'open';
  return found;
end $$;

create or replace function public.v2_block(who text, yes boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return false; end if;
  select id into them from profiles where username = lower(who);
  if them is null or them = me then return false; end if;
  if yes then
    insert into v2_blocks (user_id, blocked) values (me, them) on conflict do nothing;
    update v2_invites i set state = 'declined' where i.sender = them and i.recipient = me and i.state = 'open';
  else delete from v2_blocks b where b.user_id = me and b.blocked = them; end if;
  return true;
end $$;

revoke execute on function public.v2_social(text, bigint, boolean), public.v2_say(text, text), public.v2_invite(text, text, text, int),
  public.v2_answer(bigint, boolean), public.v2_uninvite(), public.v2_block(text, boolean) from public, anon;
grant execute on function public.v2_social(text, bigint, boolean), public.v2_say(text, text), public.v2_invite(text, text, text, int),
  public.v2_answer(bigint, boolean), public.v2_uninvite(), public.v2_block(text, boolean) to authenticated;
