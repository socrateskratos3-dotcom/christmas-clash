-- =====================================================================
-- Christmas Clash V2: tournaments (single elimination and round robin)
-- Paste this whole file into: Supabase dashboard > SQL Editor > New query > Run.
-- It is safe to run more than once. It needs schema.sql and v2_social.sql and changes nothing in them.
-- =====================================================================

-- kind: se = single elimination, rr = round robin. gban: the fighters nobody can use. race: games to win a match (2 ahead)
create table if not exists public.v2_tours (
  id         bigint generated always as identity primary key,
  name       text not null check (char_length(name) between 3 and 30),
  host       uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('se','rr')),
  state      text not null default 'open' check (state in ('open','live','done','cancelled')),
  race       int  not null default 9 check (race between 1 and 9),
  gban       int[] not null default '{}',
  remain     bigint not null default 0,          -- matches still to play
  rounds     int  not null default 0,            -- single elimination only
  champ      text,
  created_at timestamptz not null default now(),
  touched_at timestamptz not null default now()
);
create index if not exists v2_tours_state on public.v2_tours (state, id desc);
create table if not exists public.v2_tour_players (
  tour    bigint not null references public.v2_tours(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seed    int,
  gone    boolean not null default false,        -- left or removed after the start
  w int not null default 0, l int not null default 0,      -- matches
  gw int not null default 0, gl int not null default 0,    -- games
  primary key (tour, user_id)
);
create index if not exists v2_tour_players_user on public.v2_tour_players (user_id);
-- Single elimination: the whole bracket is made at the start. Round robin: a row appears when two players first meet (a < b).
create table if not exists public.v2_tour_matches (
  id        bigint generated always as identity primary key,
  tour      bigint not null references public.v2_tours(id) on delete cascade,
  rnd       int not null default 0,
  slot      int not null default 0,
  a uuid references public.profiles(id) on delete cascade,
  b uuid references public.profiles(id) on delete cascade,
  wa int not null default 0, wb int not null default 0,
  bana int[], banb int[],                        -- null = has not finished banning
  winner    uuid,
  how       text check (how in ('played','bye','walkover','host')),
  room      text, room_by uuid, room_at timestamptz,
  ina boolean not null default false, inb boolean not null default false,   -- both sides opened the match
  claim     uuid, claim_n int, claim_at timestamptz,   -- one player says "I won game n", the other has not answered yet
  odd       boolean not null default false,      -- the two reports did not match
  moved_at  timestamptz not null default now()
);
create index if not exists v2_tour_matches_tour on public.v2_tour_matches (tour, rnd, slot);
create index if not exists v2_tour_matches_a on public.v2_tour_matches (a) where winner is null;
create index if not exists v2_tour_matches_b on public.v2_tour_matches (b) where winner is null;
create unique index if not exists v2_tour_matches_pair on public.v2_tour_matches (tour, a, b) where rnd = 0;

-- Nobody can read or write the tables directly, only through the functions below.
alter table public.v2_tours        enable row level security;
alter table public.v2_tour_players enable row level security;
alter table public.v2_tour_matches enable row level security;
revoke all on public.v2_tours, public.v2_tour_players, public.v2_tour_matches from anon, authenticated;

-- ---------- inside only (not granted to players) ----------
create or replace function public.v2_tour_champ(p_tour bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- the best record wins: matches, then games won minus lost, then games won. Still level = they share the title
  update v2_tours t set state = 'done', touched_at = now(), champ = (
    select string_agg(q.username, ' and ' order by q.username) from (
      select p.username, rank() over (order by x.w desc, x.gw - x.gl desc, x.gw desc) as r
      from v2_tour_players x join profiles p on p.id = x.user_id where x.tour = p_tour and not x.gone) q where q.r = 1)
  where t.id = p_tour and t.state = 'live';
end $$;

-- Gives a match to a player and moves the bracket on. The caller holds the lock on the tournament.
create or replace function public.v2_tour_give(p_match bigint, p_who uuid, p_how text)
returns void language plpgsql security definer set search_path = public as $$
declare m v2_tour_matches; t v2_tours; n v2_tour_matches; lo uuid; ga boolean; gb boolean; who uuid := p_who; mid bigint := p_match; how_ text := p_how; wg int; lg int;
begin
  loop
    select * into m from v2_tour_matches where id = mid;
    if m.id is null or m.winner is not null then return; end if;
    select * into t from v2_tours where id = m.tour;
    lo := case when who = m.a then m.b else m.a end;
    if how_ <> 'played' then
      if who = m.a then m.wa := t.race; else m.wb := t.race; end if;
    end if;
    update v2_tour_matches set winner = who, how = how_, wa = m.wa, wb = m.wb, room = null, room_by = null, claim = null, moved_at = now() where id = mid;
    if how_ <> 'bye' then
      wg := case when who = m.a then m.wa else m.wb end; lg := case when who = m.a then m.wb else m.wa end;
      update v2_tour_players set w = w + 1, gw = gw + wg, gl = gl + lg where tour = t.id and user_id = who;
      update v2_tour_players set l = l + 1, gw = gw + lg, gl = gl + wg where tour = t.id and user_id = lo;
      update v2_tours set remain = remain - 1, touched_at = now() where id = t.id returning * into t;
    end if;
    if t.kind = 'rr' then
      if t.remain <= 0 then perform v2_tour_champ(t.id); end if;
      return;
    end if;
    if m.rnd >= t.rounds then
      update v2_tours set state = 'done', champ = (select username from profiles where id = who), touched_at = now() where id = t.id;
      return;
    end if;
    update v2_tour_matches set a = case when m.slot % 2 = 0 then who else a end, b = case when m.slot % 2 = 1 then who else b end, moved_at = now()
      where tour = t.id and rnd = m.rnd + 1 and slot = m.slot / 2 returning * into n;
    if n.a is null or n.b is null then return; end if;
    -- someone who already left the tournament loses the next match at once
    select gone into ga from v2_tour_players where tour = t.id and user_id = n.a;
    select gone into gb from v2_tour_players where tour = t.id and user_id = n.b;
    if not coalesce(ga, true) and not coalesce(gb, true) then return; end if;
    mid := n.id; how_ := 'walkover'; who := case when coalesce(ga, true) and not coalesce(gb, true) then n.b else n.a end;
  end loop;
end $$;

-- One more game for p_who. Ends the match at `race` games with at least 2 ahead.
create or replace function public.v2_tour_game(p_match bigint, p_who uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m v2_tour_matches; r int;
begin
  update v2_tour_matches set wa = wa + (a = p_who)::int, wb = wb + (b = p_who)::int, claim = null, claim_n = null, claim_at = null, odd = false, moved_at = now()
    where id = p_match and winner is null returning * into m;
  if m.id is null then return; end if;
  update v2_tours set touched_at = now() where id = m.tour returning race into r;
  if greatest(m.wa, m.wb) >= r and abs(m.wa - m.wb) >= 2 then perform v2_tour_give(m.id, p_who, 'played'); end if;
end $$;

-- A win that the other player never answered counts after 20 seconds (their game crashed or they closed it).
create or replace function public.v2_tour_settle(p_tour bigint)
returns void language plpgsql security definer set search_path = public as $$
declare m record;
begin
  for m in select id, claim from v2_tour_matches where tour = p_tour and winner is null and claim is not null and claim_at <= now() - interval '20 seconds' loop
    perform v2_tour_game(m.id, m.claim);
  end loop;
end $$;

-- ---------- for players ----------
create or replace function public.v2_tour_list()
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); res json;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  -- a week without anything happening closes a tournament
  update v2_tours set state = 'cancelled' where state in ('open','live') and touched_at < now() - interval '7 days';
  select json_build_object('tours', coalesce(json_agg(json_build_object('id', q.id, 'name', q.name, 'kind', q.kind, 'state', q.state, 'host', q.username,
      'n', q.n, 'in', q.mine, 'champ', q.champ) order by q.o, q.id desc), '[]'::json)) into res
  from (select t.id, t.name, t.kind, t.state, t.champ, p.username, (select count(*) from v2_tour_players x where x.tour = t.id) as n,
               exists (select 1 from v2_tour_players x where x.tour = t.id and x.user_id = me) as mine,
               case t.state when 'open' then 1 when 'live' then 0 else 2 end as o
        from v2_tours t join profiles p on p.id = t.host
        where t.state in ('open','live') or t.id in (select d.id from v2_tours d where d.state = 'done' order by d.touched_at desc limit 20)
        order by o, t.id desc limit 200) q;
  return res;
end $$;

create or replace function public.v2_tour_new(p_name text, p_kind text, p_gban int[])
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b text; nid bigint; g int[];
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  b := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 30);
  if char_length(b) < 3 then return json_build_object('error', 'name'); end if;
  select array_agg(distinct x) into g from unnest(p_gban) x where x between 0 and 48;
  if p_kind is null or p_kind not in ('se','rr') or coalesce(cardinality(g), 0) <> 5 then return json_build_object('error', 'bad'); end if;
  perform pg_advisory_xact_lock(hashtextextended('v2_tour' || me::text, 0));
  if exists (select 1 from v2_tours where host = me and state in ('open','live') and touched_at > now() - interval '7 days') then
    return json_build_object('error', 'one'); end if;
  insert into v2_tours (name, host, kind, gban) values (b, me, p_kind, g) returning id into nid;
  insert into v2_tour_players (tour, user_id) values (nid, me);
  return json_build_object('ok', true, 'id', nid);
end $$;

-- p_yes: join. Otherwise leave: before the start you are simply off the list, after it every match you have left goes to the other player.
create or replace function public.v2_tour_join(p_tour bigint, p_yes boolean)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t v2_tours;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  select * into t from v2_tours where id = p_tour for update;
  if t.id is null or t.state in ('done','cancelled') then return json_build_object('error', 'over'); end if;
  if p_yes then
    if t.state <> 'open' then return json_build_object('error', 'started'); end if;
    insert into v2_tour_players (tour, user_id) values (t.id, me) on conflict do nothing;
    update v2_tours set touched_at = now() where id = t.id;
  else perform v2_tour_out(t.id, me); end if;
  return json_build_object('ok', true);
end $$;

-- inside only: takes a player out. The caller holds the lock.
create or replace function public.v2_tour_out(p_tour bigint, p_who uuid)
returns void language plpgsql security definer set search_path = public as $$
declare t v2_tours; m record; k bigint;
begin
  select * into t from v2_tours where id = p_tour;
  if t.state = 'open' then delete from v2_tour_players where tour = t.id and user_id = p_who; return; end if;
  if t.state <> 'live' then return; end if;
  update v2_tour_players set gone = true where tour = t.id and user_id = p_who and not gone;
  if not found then return; end if;
  if t.kind = 'se' then
    for m in select id, a, b from v2_tour_matches where tour = t.id and winner is null and a is not null and b is not null and p_who in (a, b) loop
      perform v2_tour_give(m.id, case when m.a = p_who then m.b else m.a end, 'walkover'); end loop;
    return;
  end if;
  -- matches that had begun first, then everyone who had not met this player yet
  for m in select x.id, case when x.a = p_who then x.b else x.a end as other from v2_tour_matches x where x.tour = t.id and x.winner is null and p_who in (x.a, x.b) loop
    perform v2_tour_give(m.id, m.other, 'walkover'); end loop;
  with g as (
    insert into v2_tour_matches (tour, a, b, wa, wb, winner, how)
    select t.id, least(p_who, x.user_id), greatest(p_who, x.user_id), case when x.user_id < p_who then t.race else 0 end, case when x.user_id < p_who then 0 else t.race end, x.user_id, 'walkover'
    from v2_tour_players x where x.tour = t.id and not x.gone and x.user_id <> p_who
      and not exists (select 1 from v2_tour_matches y where y.tour = t.id and y.a = least(p_who, x.user_id) and y.b = greatest(p_who, x.user_id))
    returning winner)
  , u as (update v2_tour_players x set w = x.w + 1, gw = x.gw + t.race from g where x.tour = t.id and x.user_id = g.winner returning 1)
  select count(*) into k from u;
  update v2_tour_players set l = l + k, gl = gl + k * t.race where tour = t.id and user_id = p_who;
  update v2_tours set remain = remain - k, touched_at = now() where id = t.id returning * into t;
  if t.state = 'live' and t.remain <= 0 then perform v2_tour_champ(t.id); end if;
end $$;

-- What the host can do: start, cancel, finish (round robin: the table as it is now decides), remove a player, give an elimination match to a player.
create or replace function public.v2_tour_host(p_tour bigint, p_do text, p_who text default null)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t v2_tours; them uuid; n int; size int := 1; rs int := 0; ord int[] := '{1}'; i int; m v2_tour_matches; r record;
begin
  select * into t from v2_tours where id = p_tour for update;
  if t.id is null or me is null or t.host <> me then return json_build_object('error', 'host'); end if;
  if t.state in ('done','cancelled') then return json_build_object('error', 'over'); end if;
  if p_do = 'cancel' then update v2_tours set state = 'cancelled', touched_at = now() where id = t.id;
  elsif p_do = 'finish' then
    if t.kind <> 'rr' or t.state <> 'live' or not exists (select 1 from v2_tour_players where tour = t.id and w > 0) then return json_build_object('error', 'bad'); end if;
    perform v2_tour_champ(t.id);
  elsif p_do in ('remove','win') then
    select p.id into them from profiles p join v2_tour_players x on x.user_id = p.id and x.tour = t.id where p.username = lower(p_who);
    if them is null then return json_build_object('error', 'no_player'); end if;
    if t.state = 'live' and t.kind = 'se' then select * into m from v2_tour_matches where tour = t.id and winner is null and a is not null and b is not null and them in (a, b) limit 1; end if;
    -- the host does not decide a match the host plays in
    if m.id is not null and me in (m.a, m.b) and me <> them then return json_build_object('error', 'own'); end if;
    if p_do = 'remove' then perform v2_tour_out(t.id, them);
    else
      if m.id is null or me in (m.a, m.b) then return json_build_object('error', 'bad'); end if;
      perform v2_tour_give(m.id, them, 'host');
    end if;
  elsif p_do = 'start' then
    if t.state <> 'open' then return json_build_object('error', 'started'); end if;
    select count(*) into n from v2_tour_players where tour = t.id;
    if n < 4 then return json_build_object('error', 'few'); end if;
    update v2_tour_players x set seed = q.s from (select user_id, row_number() over (order by random()) as s from v2_tour_players where tour = t.id) q where x.tour = t.id and x.user_id = q.user_id;
    if t.kind = 'rr' then
      update v2_tours set state = 'live', touched_at = now(), remain = n::bigint * (n - 1) / 2 where id = t.id;
    else
      -- standard bracket order 1-8, 4-5, 2-7, 3-6: free passes are spread out and nobody gets two
      while size < n loop
        size := size * 2; rs := rs + 1;
        select array_agg(v order by o, h) into ord from (select o, 1 as h, case when o % 2 = 1 then s else size + 1 - s end as v from unnest(ord) with ordinality u(s, o)
          union all select o, 2, case when o % 2 = 1 then size + 1 - s else s end from unnest(ord) with ordinality u(s, o)) q;
      end loop;
      update v2_tours set state = 'live', touched_at = now(), rounds = rs, remain = n - 1 where id = t.id;
      insert into v2_tour_matches (tour, rnd, slot) select t.id, g, s from generate_series(2, rs) g, lateral generate_series(0, (size >> g) - 1) s;
      insert into v2_tour_matches (tour, rnd, slot, a, b)
        select t.id, 1, s, x.user_id, y.user_id from generate_series(0, size / 2 - 1) s
        left join v2_tour_players x on x.tour = t.id and x.seed = ord[s * 2 + 1] left join v2_tour_players y on y.tour = t.id and y.seed = ord[s * 2 + 2];
      for r in select id, coalesce(a, b) as w from v2_tour_matches where tour = t.id and rnd = 1 and (a is null or b is null) loop
        perform v2_tour_give(r.id, r.w, 'bye'); end loop;
    end if;
  else return json_build_object('error', 'bad'); end if;
  return json_build_object('ok', true);
end $$;

-- One tournament as everybody sees it. p_rnd: which round of a big bracket (up to 32 players the whole bracket comes along).
create or replace function public.v2_tour_view(p_tour bigint, p_rnd int default 0)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t v2_tours; res json; n int; rd int := p_rnd;
begin
  if me is null or not exists (select 1 from profiles where id = me) then return json_build_object('error', 'auth'); end if;
  if exists (select 1 from v2_tour_matches where tour = p_tour and winner is null and claim is not null and claim_at <= now() - interval '20 seconds') then
    perform 1 from v2_tours where id = p_tour for update; perform v2_tour_settle(p_tour); end if;
  select * into t from v2_tours where id = p_tour;
  if t.id is null then return json_build_object('error', 'over'); end if;
  select count(*) into n from v2_tour_players where tour = t.id;
  if t.kind = 'se' and (rd is null or rd < 1 or rd > t.rounds) then select coalesce(min(rnd), t.rounds) into rd from v2_tour_matches where tour = t.id and winner is null; end if;
  select json_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'state', t.state, 'race', t.race, 'gban', t.gban, 'remain', t.remain, 'rounds', t.rounds, 'champ', t.champ, 'n', n, 'rnd', rd,
    'host', (select username from profiles where id = t.host), 'ishost', t.host = me,
    'me', (select json_build_object('w', w, 'l', l, 'gone', gone) from v2_tour_players where tour = t.id and user_id = me),
    -- everyone, best record first. Always includes me
    'players', (select coalesce(json_agg(json_build_object('u', q.username, 'on', q.live, 'gone', q.gone, 'w', q.w, 'l', q.l, 'gw', q.gw, 'gl', q.gl, 'r', q.r) order by q.r, q.username), '[]'::json)
      from (select p.username, x.*, coalesce(v.last_seen > now() - interval '45 seconds', false) as live, rank() over (order by x.gone, x.w desc, x.gw - x.gl desc, x.gw desc) as r,
                   row_number() over (order by x.gone, x.w desc, x.gw - x.gl desc, x.gw desc, p.username) as i
            from v2_tour_players x join profiles p on p.id = x.user_id left join v2_presence v on v.user_id = x.user_id where x.tour = t.id) q where q.i <= 300 or q.user_id = me),
    'matches', (select coalesce(json_agg(json_build_object('r', q.rnd, 's', q.slot, 'a', q.an, 'b', q.bn, 'wa', q.wa, 'wb', q.wb, 'w', q.wn, 'how', q.how, 'odd', q.odd) order by q.rnd, q.slot, q.moved_at desc), '[]'::json)
      from (select m.*, pa.username as an, pb.username as bn, case when m.winner = m.a then 1 when m.winner = m.b then 2 else 0 end as wn
            from v2_tour_matches m left join profiles pa on pa.id = m.a left join profiles pb on pb.id = m.b
            where m.tour = t.id and case when t.kind = 'rr' then m.wa + m.wb > 0 when n <= 32 then true else m.rnd = rd end
            order by case when t.kind = 'rr' then m.moved_at end desc, m.rnd, m.slot limit 600) q),
    -- who I can play now, players who are online first
    'todo', case when t.state = 'live' then (select coalesce(json_agg(json_build_object('u', q.username, 'on', q.live, 'wait', q.waits, 'mw', q.mw, 'ow', q.ow, 'odd', q.odd, 'claim', q.can, 'r', q.rnd) order by q.waits desc, q.live desc, q.username), '[]'::json)
      from (select * from (
        select p.username, coalesce(v.last_seen > now() - interval '45 seconds', false) as live, coalesce(m.room_by = x.user_id and m.room_at > now() - interval '25 seconds', false) as waits,
               coalesce(case when m.a = me then m.wa else m.wb end, 0) as mw, coalesce(case when m.a = me then m.wb else m.wa end, 0) as ow, coalesce(m.odd, false) as odd, coalesce(m.rnd, 0) as rnd,
               t.kind = 'se' and m.moved_at < now() - interval '10 minutes' and coalesce(v.last_seen < now() - interval '3 minutes', true) as can
        from v2_tour_players x join profiles p on p.id = x.user_id left join v2_presence v on v.user_id = x.user_id
        left join v2_tour_matches m on m.tour = t.id and ((m.a = me and m.b = x.user_id) or (m.b = me and m.a = x.user_id))
        where x.tour = t.id and x.user_id <> me and not x.gone and m.winner is null and (t.kind = 'rr' or m.id is not null)
          and exists (select 1 from v2_tour_players y where y.tour = t.id and y.user_id = me and not y.gone)) z
        order by z.waits desc, z.live desc, z.username limit 200) q) end) into res;
  return res;
end $$;

-- Short check while the menus are open: my running tournaments and who is waiting for me.
create or replace function public.v2_tour_mine()
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); res json;
begin
  if me is null then return json_build_object('error', 'auth'); end if;
  select coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'kind', t.kind, 'state', t.state,
    'next', (select json_build_object('u', p.username, 'wait', q.waits, 'm', q.id) from (
        select m.id, case when m.a = me then m.b else m.a end as other, coalesce(m.room_by <> me and m.room_at > now() - interval '25 seconds', false) as waits
        from v2_tour_matches m where m.tour = t.id and m.winner is null and me in (m.a, m.b) and m.a is not null and m.b is not null) q
      join profiles p on p.id = q.other where t.state = 'live' and (q.waits or t.kind = 'se') order by q.waits desc limit 1)) order by t.id), '[]'::json) into res
  from v2_tours t join v2_tour_players x on x.tour = t.id and x.user_id = me and not x.gone where t.state in ('open','live');
  return res;
end $$;

-- "I want to play p_who now." The first of the two opens a room, the second is told which room to enter.
create or replace function public.v2_tour_play(p_tour bigint, p_who text, p_room text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; t v2_tours; m v2_tour_matches;
begin
  if p_room is null or p_room !~ '^[A-Z0-9]{5}$' then return json_build_object('error', 'bad'); end if;
  select * into t from v2_tours where id = p_tour for update;
  if t.id is null or t.state <> 'live' then return json_build_object('error', 'over'); end if;
  select id into them from profiles where username = lower(p_who);
  if me is null or them is null or me = them or (select count(*) from v2_tour_players where tour = t.id and user_id in (me, them) and not gone) <> 2 then
    return json_build_object('error', 'no_match'); end if;
  if t.kind = 'rr' then insert into v2_tour_matches (tour, a, b) values (t.id, least(me, them), greatest(me, them)) on conflict (tour, a, b) where rnd = 0 do nothing; end if;
  select * into m from v2_tour_matches where tour = t.id and ((a = me and b = them) or (a = them and b = me)) order by winner nulls first limit 1;
  if m.id is null then return json_build_object('error', 'no_match'); end if;
  if m.winner is not null then return json_build_object('error', 'played'); end if;
  if m.room_by = them and m.room_at > now() - interval '25 seconds' then return json_build_object('ok', true, 'join', m.room); end if;
  update v2_tour_matches set room = p_room, room_by = me, room_at = now() where id = m.id;
  return json_build_object('ok', true);
end $$;

-- Both games are connected. Gives the score and the bans to go on from.
create or replace function public.v2_tour_begin(p_tour bigint, p_who text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; t v2_tours; m v2_tour_matches; s boolean;
begin
  select * into t from v2_tours where id = p_tour for update;
  select id into them from profiles where username = lower(p_who);
  -- a win from last time that was never answered counts now
  select * into m from v2_tour_matches where tour = p_tour and winner is null and claim is not null and ((a = me and b = them) or (a = them and b = me));
  if m.id is not null then perform v2_tour_game(m.id, m.claim); end if;
  select * into t from v2_tours where id = p_tour;
  select * into m from v2_tour_matches where tour = p_tour and ((a = me and b = them) or (a = them and b = me)) order by winner nulls first limit 1;
  if t.state is distinct from 'live' or m.id is null then return json_build_object('error', 'no_match'); end if;
  if m.winner is not null then return json_build_object('error', 'played'); end if;
  s := m.a = me;
  update v2_tour_matches set room = null, room_by = null, room_at = null, ina = ina or s, inb = inb or not s where id = m.id;
  return json_build_object('ok', true, 'race', t.race, 'gban', t.gban, 'mw', case when s then m.wa else m.wb end, 'ow', case when s then m.wb else m.wa end,
    'mb', case when s then m.bana else m.banb end, 'ob', case when s then m.banb else m.bana end);
end $$;

-- My bans for this match, up to 3. They stay the same until the match is over.
create or replace function public.v2_tour_ban(p_tour bigint, p_who text, p_bans int[])
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; g int[]; bs int[];
begin
  select gban into g from v2_tours where id = p_tour and state = 'live' for update;
  select id into them from profiles where username = lower(p_who);
  select coalesce(array_agg(distinct x), '{}') into bs from unnest(p_bans) x;
  if g is null or cardinality(bs) > 3 or exists (select 1 from unnest(bs) x where x is null or x not between 0 and 48 or x = any(g)) then return json_build_object('error', 'bad'); end if;
  update v2_tour_matches x set bana = case when x.a = me then coalesce(x.bana, bs) else x.bana end, banb = case when x.b = me then coalesce(x.banb, bs) else x.banb end
    where x.tour = p_tour and x.winner is null and ((x.a = me and x.b = them) or (x.a = them and x.b = me));
  if not found then return json_build_object('error', 'no_match'); end if;
  return json_build_object('ok', true);
end $$;

-- Game p_n is over. A loss counts at once. A win counts when the other player says so too, or says nothing for 20 seconds.
create or replace function public.v2_tour_report(p_tour bigint, p_who text, p_n int, p_won boolean)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; m v2_tour_matches; r int;
begin
  select race into r from v2_tours where id = p_tour and state = 'live' for update;
  select id into them from profiles where username = lower(p_who);
  select * into m from v2_tour_matches where tour = p_tour and winner is null and ((a = me and b = them) or (a = them and b = me));
  if r is null or m.id is null or p_won is null then return json_build_object('ok', true, 'late', true); end if;
  if not (m.ina and m.inb) then return json_build_object('error', 'no_match'); end if;
  -- the other player's win in the game before is still open, and I am already past it
  if p_n = m.wa + m.wb + 2 and m.claim is not null and m.claim_n = p_n - 1 then
    perform v2_tour_game(m.id, m.claim); select * into m from v2_tour_matches where id = m.id;
  end if;
  if p_n is distinct from m.wa + m.wb + 1 or m.winner is not null then return json_build_object('ok', true, 'late', true); end if;
  if not p_won then perform v2_tour_game(m.id, them);
  elsif m.claim = them then update v2_tour_matches set claim = null, claim_n = null, claim_at = null, odd = true where id = m.id;
  elsif m.claim is null then update v2_tour_matches set claim = me, claim_n = p_n, claim_at = now() where id = m.id; end if;
  return json_build_object('ok', true);
end $$;

-- Single elimination: my opponent has not been here for 10 minutes, so I go through.
create or replace function public.v2_tour_absent(p_tour bigint)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m v2_tour_matches; o uuid;
begin
  perform 1 from v2_tours where id = p_tour and state = 'live' and kind = 'se' for update;
  if not found then return json_build_object('error', 'over'); end if;
  select * into m from v2_tour_matches where tour = p_tour and winner is null and a is not null and b is not null and me in (a, b) limit 1;
  o := case when m.a = me then m.b else m.a end;
  if m.id is null or m.moved_at > now() - interval '10 minutes' or exists (select 1 from v2_presence where user_id = o and last_seen > now() - interval '3 minutes') then
    return json_build_object('error', 'here'); end if;
  perform v2_tour_give(m.id, me, 'walkover');
  return json_build_object('ok', true);
end $$;

revoke execute on function public.v2_tour_champ(bigint), public.v2_tour_give(bigint, uuid, text), public.v2_tour_game(bigint, uuid), public.v2_tour_settle(bigint), public.v2_tour_out(bigint, uuid) from public, anon, authenticated;
revoke execute on function public.v2_tour_list(), public.v2_tour_new(text, text, int[]), public.v2_tour_join(bigint, boolean), public.v2_tour_host(bigint, text, text), public.v2_tour_view(bigint, int),
  public.v2_tour_mine(), public.v2_tour_play(bigint, text, text), public.v2_tour_begin(bigint, text), public.v2_tour_ban(bigint, text, int[]), public.v2_tour_report(bigint, text, int, boolean), public.v2_tour_absent(bigint) from public, anon;
grant execute on function public.v2_tour_list(), public.v2_tour_new(text, text, int[]), public.v2_tour_join(bigint, boolean), public.v2_tour_host(bigint, text, text), public.v2_tour_view(bigint, int),
  public.v2_tour_mine(), public.v2_tour_play(bigint, text, text), public.v2_tour_begin(bigint, text), public.v2_tour_ban(bigint, text, int[]), public.v2_tour_report(bigint, text, int, boolean), public.v2_tour_absent(bigint) to authenticated;
