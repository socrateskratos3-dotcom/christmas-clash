-- =====================================================================
-- Christmas Clash Squads: cloud saves, recruits rolled on the server, arena
-- Paste this whole file into: Supabase dashboard > SQL Editor > New query > Run.
-- It is safe to run more than once. It only adds new things and uses the accounts of the other games (table profiles).
-- =====================================================================

create table if not exists public.sq_players (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  save    jsonb not null,
  rev     bigint not null default 1,
  prev    jsonb,                                   -- the save before the last forced replacement, a safety net
  made    timestamptz not null default now(),
  upd     timestamptz not null default now(),
  clock   timestamptz not null default now(),      -- every newly won battle moves this forward: nobody can win faster than the game allows
  day     date not null default (now() at time zone 'Asia/Manila')::date,
  dleft   int not null default 10,                 -- tickets from daily goals and the daily trial that may still arrive
  rp      int not null default 0 check (rp >= 0),  -- arena points
  wins    int not null default 0,
  losses  int not null default 0,
  held    int not null default 0,                  -- battles that the saved team won while its owner was away
  aday    date,
  awins   int not null default 0,                  -- arena wins on that day
  reached timestamptz not null default now()
);
create index if not exists sq_players_rp on public.sq_players (rp desc, reached);

create table if not exists public.sq_games (
  id    bigint generated always as identity primary key,
  a     uuid not null references public.profiles(id) on delete cascade,
  b     uuid references public.profiles(id) on delete cascade,      -- null: a team of the computer
  state text not null default 'live' check (state in ('live','won','lost')),
  d     int not null default 0,
  made  timestamptz not null default now()
);
create index if not exists sq_games_a on public.sq_games (a, made desc);
create index if not exists sq_games_b on public.sq_games (b, made desc);

alter table public.sq_players enable row level security;
alter table public.sq_games enable row level security;
revoke all on public.sq_players, public.sq_games from public, anon, authenticated;

-- ---------- small helpers ----------
-- a whole number out of a save, whatever is in there
create or replace function public.sq_n(j jsonb, lo bigint, hi bigint, d bigint default null)
returns bigint language sql immutable set search_path = public as $$
  select case when jsonb_typeof(j) = 'number' then least(hi, greatest(lo, floor(least(1e15, greatest(-1e15, (j#>>'{}')::numeric)))))::bigint else coalesce(d, lo) end $$;

-- shards that were spent to reach a number of stars
create or replace function public.sq_spent(st bigint) returns int language sql immutable set search_path = public as $$
  select (array[0,20,60,140,300])[least(5, greatest(1, st))::int] $$;

-- which fighters have a form: 1 Legendary (all 49), 2 Mythical, 4 Secret
create or replace function public.sq_has(l int) returns int[] language sql immutable set search_path = public as $$
  select case l when 2 then array[0,2,3,4,8,22,26,28,30,32,33,36,47] when 4 then array[0] else (select array_agg(i) from generate_series(0,48) i) end $$;

create or replace function public.sq_one(oe jsonb, ne jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare total int; s int; f jsonb := oe->'fm'; ne2 jsonb := case when jsonb_typeof(ne) = 'object' then ne else oe end; l int;
begin
  total := sq_n(oe->'sh', 0, 1000000) + sq_spent(sq_n(oe->'st', 1, 5));
  s := greatest(sq_n(oe->'st', 1, 5), sq_n(ne2->'st', 1, 5));
  if sq_spent(s) > total then s := sq_n(oe->'st', 1, 5); end if;
  l := sq_n(ne2->'l', 0, 4);
  if not f @> to_jsonb(l) then l := sq_n(oe->'l', 0, 4); end if;
  return jsonb_build_object('lv', sq_n(ne2->'lv', 1, 50), 'st', s, 'sh', total - sq_spent(s), 'fm', f, 'l', l,
    'sk', (select jsonb_agg(sq_n(ne2->'sk'->i, 1, 10) order by i) from generate_series(0, 4) i),
    'it', (select jsonb_agg(sq_n(ne2->'it'->i, 0, 1000000000) order by i) from generate_series(0, 5) i));
end $$;

-- tickets from first wins between two points of the ladder and the story
create or replace function public.sq_won(s0 bigint, s1 bigint, c0 bigint, c1 bigint) returns bigint language sql immutable set search_path = public as $$
  select (s1 - s0) + 2 * (s1 / 5 - s0 / 5) + (c1 - c0) + 2 * (c1 / 8 - c0 / 8) + case when c0 < 48 and c1 = 48 then 7 else 0 end $$;

-- the save that is kept: levels, items and coins come from the device, fighters, forms, shards and recruit counters only from the server
create or replace function public.sq_merge(o jsonb, n jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare own jsonb; w jsonb := 'null'; hunt jsonb;
begin
  select jsonb_object_agg(k, sq_one(v, n->'own'->k)) into own from jsonb_each(o->'own') e(k, v);
  if jsonb_typeof(n->'wish') = 'number' and sq_n(n->'wish', -1, 99) between 0 and 48 then w := to_jsonb(sq_n(n->'wish', 0, 48)); end if;
  select jsonb_agg(greatest(sq_n(o->'hunt'->i, 0, 10), sq_n(n->'hunt'->i, 0, 10)) order by i) into hunt from generate_series(0, 2) i;
  return jsonb_build_object('v', 1, 'co', sq_n(n->'co', 0, 100000000), 'bk', sq_n(n->'bk', 0, 1000000), 'tk', sq_n(n->'tk', 0, 1000000),
    'own', coalesce(own, '{}'), 'wish', w, 'pl', o->'pl', 'pm', o->'pm', 'pw', case when w is distinct from coalesce(o->'wish', 'null') then '0' else o->'pw' end, 'nr', o->'nr', 'free', o->'free',
    'st', greatest(sq_n(o->'st', 0, 100000), sq_n(n->'st', 0, 100000)), 'ch', greatest(sq_n(o->'ch', 0, 48), sq_n(n->'ch', 0, 48)), 'hunt', hunt,
    'bag', (select coalesce(jsonb_agg(jsonb_build_object('u', sq_n(b->'u', 0, 1000000000), 'k', left(b->>'k', 8), 'r', sq_n(b->'r', 0, 6), 'lv', sq_n(b->'lv', 0, 10)) order by i), '[]')
      from jsonb_array_elements(case when jsonb_typeof(n->'bag') = 'array' then n->'bag' else '[]' end) with ordinality x(b, i) where i <= 240 and jsonb_typeof(b) = 'object'),
    'uid', sq_n(n->'uid', 1, 1000000000),
    'team', (select coalesce(jsonb_agg(sq_n(t, 0, 48) order by i), '[]') from jsonb_array_elements(case when jsonb_typeof(n->'team') = 'array' then n->'team' else '[]' end) with ordinality x(t, i) where i <= 3 and o->'own' ? (sq_n(t, 0, 48))::text),
    'day', jsonb_build_object('k', left(coalesce(n->'day'->>'k', ''), 12), 'w', sq_n(n->'day'->'w', 0, 100000), 's', sq_n(n->'day'->'s', 0, 100000), 'got', sq_n(n->'day'->'got', 0, 7), 'tr', sq_n(n->'day'->'tr', 0, 1)));
end $$;

-- coins that went into levels and skills, plus what is left. A save far above what play can give is refused
create or replace function public.sq_worth(s jsonb) returns bigint language sql immutable set search_path = public as $$
  select sq_n(s->'co', 0, 100000000) + coalesce(sum((sq_n(v->'lv', 1, 50) - 1) * (20 + 5 * sq_n(v->'lv', 1, 50))
    + (select sum((sq_n(x, 1, 10) - 1) * (40 + 10 * sq_n(x, 1, 10))) from jsonb_array_elements(v->'sk') x)), 0)::bigint from jsonb_each(s->'own') e(k, v) $$;
create or replace function public.sq_top(s jsonb) returns bigint language sql immutable set search_path = public as $$
  select sq_n(s->'st', 0, 100000) + sq_n(s->'ch', 0, 48) + sq_n(s->'hunt'->0, 0, 10) + sq_n(s->'hunt'->1, 0, 10) + sq_n(s->'hunt'->2, 0, 10) $$;
create or replace function public.sq_fair(s jsonb, since timestamptz) returns boolean language sql stable set search_path = public as $$
  select sq_worth(s) <= 30000 + sq_top(s) * 3000 + extract(epoch from now() - since) / 8 * (700 + 30 * sq_top(s)) $$;

-- the three fighters of a save with the items they wear, for other players
create or replace function public.sq_team(s jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t, 'l', o->'l', 'lv', o->'lv', 'st', o->'st', 'sk', o->'sk',
    'it', (select jsonb_agg((select b - 'u' from jsonb_array_elements(s->'bag') b where b->'u' = u limit 1) order by j) from jsonb_array_elements(o->'it') with ordinality y(u, j))) order by i), '[]')
  from jsonb_array_elements(s->'team') with ordinality x(t, i) cross join lateral (select s->'own'->(t#>>'{}') o) q where o is not null $$;

-- ---------- saves ----------
create or replace function public.sq_load(p_rev bigint default 0)
returns json language plpgsql security definer set search_path = public as $$
declare p public.sq_players;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  select * into p from public.sq_players where user_id = auth.uid();
  if not found then return json_build_object('ok', true, 'rev', 0); end if;
  return json_build_object('ok', true, 'rev', p.rev, 'upd', p.upd, 'save', case when p.rev = p_rev then null else p.save end);
end $$;

-- the first save of an account: a new starter team, or what a guest has played on this device, within what luck and time allow
create or replace function public.sq_start(p_save jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare o jsonb := '{}'; k text; v jsonb; f jsonb; s jsonb; nr bigint; legs int := 0; myth int := 0; sh bigint := 0; bases int := 0; tkmax bigint; r bigint;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  if p_save is null or jsonb_typeof(p_save) <> 'object' or jsonb_typeof(p_save->'own') is distinct from 'object' or length(p_save::text) > 200000 then return json_build_object('ok', false, 'error', 'bad_save'); end if;
  if exists (select 1 from public.sq_players where user_id = auth.uid()) then return json_build_object('ok', false, 'error', 'conflict'); end if;
  nr := sq_n(p_save->'nr', 0, 100000);
  tkmax := 10 + sq_won(0, sq_n(p_save->'st', 0, 100000), 0, sq_n(p_save->'ch', 0, 48)) + 60;
  for k, v in select * from jsonb_each(p_save->'own') loop
    if k !~ '^[0-9]{1,2}$' or k::int > 48 or jsonb_typeof(v) <> 'object' then continue; end if;
    -- the Secret form only comes from recruits on the server
    select jsonb_agg(l order by l) into f from unnest(array[0,1,2]) l where l = 0 or (l = any(array[1,2]) and k::int = any(sq_has(l)) and jsonb_typeof(v->'fm') = 'array' and v->'fm' @> to_jsonb(l));
    bases := bases + 1; if f @> '1' then legs := legs + 1; end if; if f @> '2' then myth := myth + 1; end if;
    sh := sh + sq_n(v->'sh', 0, 1000000) + sq_spent(sq_n(v->'st', 1, 5));
    o := o || jsonb_build_object(k, jsonb_build_object('lv', sq_n(v->'lv', 1, 50), 'st', sq_n(v->'st', 1, 5), 'sh', sq_n(v->'sh', 0, 1000000), 'fm', f, 'l', least(sq_n(v->'l', 0, 4), sq_n(f->-1, 0, 2))));
  end loop;
  -- the first team and one new fighter or shards for each recruit. Rare forms: a little more than bad luck protection gives
  if bases < 3 or nr > tkmax or bases > 3 + nr or legs > 4 + nr / 6 or myth > 2 + nr / 40 or sh > nr * 20 + (4 + nr / 6) * 60 or sq_n(p_save->'st', 0, 100000) > 400 then
    return json_build_object('ok', false, 'error', 'bad_save'); end if;
  s := sq_merge(jsonb_build_object('own', o, 'pl', sq_n(p_save->'pl', 0, 40), 'pm', sq_n(p_save->'pm', 0, 150), 'pw', sq_n(p_save->'pw', 0, 19), 'nr', nr,
    'free', case when nr = 0 then 10 else least(greatest(0, 10 - nr), sq_n(p_save->'free', 0, 10)) end, 'wish', p_save->'wish', 'st', 0, 'ch', 0, 'hunt', '[0,0,0]'::jsonb), p_save);
  s := jsonb_set(s, '{tk}', to_jsonb(least(sq_n(s->'tk', 0, 1000000), greatest(0, tkmax - nr))));
  if not sq_fair(s, now()) then return json_build_object('ok', false, 'error', 'bad_save'); end if;
  insert into public.sq_players (user_id, save) values (auth.uid(), s) on conflict do nothing returning rev into r;
  if r is null then return json_build_object('ok', false, 'error', 'conflict'); end if;
  return json_build_object('ok', true, 'rev', r, 'save', s);
end $$;

-- p_rev must be the newest revision, otherwise the answer is 'conflict' with the newer save. p_force: the player chose this device
create or replace function public.sq_store(p_save jsonb, p_rev bigint, p_force boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare p public.sq_players; s jsonb; steps bigint; ck timestamptz; td date := (now() at time zone 'Asia/Manila')::date; dl int; gain bigint; extra bigint;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  if p_save is null or jsonb_typeof(p_save) <> 'object' or jsonb_typeof(p_save->'own') is distinct from 'object' or length(p_save::text) > 200000 then return json_build_object('ok', false, 'error', 'bad_save'); end if;
  select * into p from public.sq_players where user_id = auth.uid() for update;
  if not found then return json_build_object('ok', false, 'error', 'no_save'); end if;
  if p.rev <> p_rev and not p_force then return json_build_object('ok', false, 'error', 'conflict', 'rev', p.rev, 'save', p.save); end if;
  s := sq_merge(p.save, p_save);
  steps := sq_top(s) - sq_top(p.save);
  ck := greatest(p.clock, now() - interval '3 days') + steps * interval '8 seconds';
  if ck > now() + interval '1 minute' then return json_build_object('ok', false, 'error', 'too_fast'); end if;
  if not sq_fair(s, p.made) then return json_build_object('ok', false, 'error', 'bad_save'); end if;
  dl := least(150, p.dleft + 5 * greatest(0, td - p.day));
  gain := sq_won(sq_n(p.save->'st', 0, 100000), sq_n(s->'st', 0, 100000), sq_n(p.save->'ch', 0, 48), sq_n(s->'ch', 0, 48));
  extra := sq_n(s->'tk', 0, 1000000) - sq_n(p.save->'tk', 0, 1000000) - gain;
  if extra > dl then s := jsonb_set(s, '{tk}', to_jsonb(sq_n(s->'tk', 0, 1000000) - (extra - dl))); extra := dl; end if;
  update public.sq_players set save = s, rev = rev + 1, prev = case when p_force then p.save else prev end, upd = now(), clock = ck, day = td, dleft = dl - greatest(0, extra)
    where user_id = auth.uid() returning rev into p.rev;
  return json_build_object('ok', true, 'rev', p.rev, 'tk', s->'tk');
end $$;

-- ---------- recruiting ----------
create or replace function public.sq_pull(p_n int, p_rev bigint)
returns json language plpgsql security definer set search_path = public as $$
declare p public.sq_players; s jsonb; own jsonb; e jsonb; out jsonb := '[]'; one jsonb; i int; l int; id int; x float8; fr boolean; w int; pl int; pm int; pw int; nr int; fre int; tk int; pool int[]; miss int[]; wished boolean; tm jsonb; sh int;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  if p_n is null or p_n not in (1, 10) then return json_build_object('ok', false, 'error', 'bad'); end if;
  select * into p from public.sq_players where user_id = auth.uid() for update;
  if not found then return json_build_object('ok', false, 'error', 'no_save'); end if;
  if p.rev is distinct from p_rev then return json_build_object('ok', false, 'error', 'conflict', 'rev', p.rev, 'save', p.save); end if;
  s := p.save; own := s->'own'; tm := s->'team'; pl := sq_n(s->'pl', 0, 1000); pm := sq_n(s->'pm', 0, 1000); pw := sq_n(s->'pw', 0, 1000); nr := sq_n(s->'nr', 0, 1000000); fre := sq_n(s->'free', 0, 10); tk := sq_n(s->'tk', 0, 1000000);
  w := case when jsonb_typeof(s->'wish') = 'number' then sq_n(s->'wish', 0, 48) end;
  if (case when fre > 0 then fre < p_n else tk < p_n end) then return json_build_object('ok', false, 'error', 'no_tickets'); end if;
  for i in 1..p_n loop
    fr := fre > 0; if fr then fre := fre - 1; else tk := tk - 1; end if;
    nr := nr + 1; pl := pl + 1; pm := pm + 1; wished := false; x := random();
    l := case when x < .001 then 4 when x < .011 then 2 when x < .061 then 1 else 0 end;
    if l = 0 and pm >= 150 then l := 2; end if;
    if l = 0 and pl >= 40 then l := 1; end if;
    if l > 0 then
      if l = 1 then pl := 0; elsif l = 2 then pm := 0; end if;
      select array_agg(q) into miss from unnest(sq_has(l)) q where not coalesce(own->(q::text)->'fm' @> to_jsonb(l), false);
      pool := coalesce(miss, sq_has(l));
    else
      if w is not null then pw := pw + 1; end if;
      if w is not null and not (fr and own ? w::text) and (pw >= 20 or random() < .1) then pw := 0; wished := true; pool := array[w];
      else select array_agg(q) into pool from generate_series(0, 48) q where q is distinct from w and not (fr and own ? q::text); end if;
    end if;
    id := pool[1 + floor(random() * array_length(pool, 1))::int]; e := own->(id::text);
    if e is null then
      e := jsonb_build_object('it', '[0,0,0,0,0,0]'::jsonb, 'lv', 1, 'st', 1, 'sk', '[1,1,1,1,1]'::jsonb, 'sh', 0, 'fm', case when l > 0 then jsonb_build_array(0, l) else '[0]'::jsonb end, 'l', l);
      one := jsonb_build_object('id', id, 'l', l, 'isNew', 1);
    elsif not e->'fm' @> to_jsonb(l) then
      e := jsonb_set(e, '{fm}', (select jsonb_agg(q order by q) from (select (z#>>'{}')::int q from jsonb_array_elements(e->'fm') z union select l) y));
      -- one Mythical or Secret in a team
      if l > (e->>'l')::int and not (l > 1 and tm @> to_jsonb(id) and exists (select 1 from jsonb_array_elements(tm) t where t <> to_jsonb(id) and (own->(t#>>'{}')->>'l')::int > 1)) then e := jsonb_set(e, '{l}', to_jsonb(l)); end if;
      one := jsonb_build_object('id', id, 'l', l, 'isNew', 1, 'form', 1);
    else
      sh := case when l > 0 then 60 else 20 end;
      e := jsonb_set(e, '{sh}', to_jsonb((e->>'sh')::int + sh)); one := jsonb_build_object('id', id, 'l', l, 'sh', sh);
    end if;
    if wished then one := one || '{"wish":1}'; end if;
    own := own || jsonb_build_object(id::text, e); out := out || jsonb_build_array(one);
  end loop;
  s := s || jsonb_build_object('own', own, 'pl', pl, 'pm', pm, 'pw', pw, 'nr', nr, 'free', fre, 'tk', tk);
  update public.sq_players set save = s, rev = rev + 1, upd = now() where user_id = auth.uid() returning rev into p.rev;
  return json_build_object('ok', true, 'rev', p.rev, 'got', out, 'save', s);
end $$;

-- ---------- arena ----------
create or replace function public.sq_me(p_who uuid) returns json language sql stable security definer set search_path = public as $$
  select json_build_object('rp', p.rp, 'wins', p.wins, 'losses', p.losses, 'held', p.held, 'today', case when p.aday = (now() at time zone 'Asia/Manila')::date then p.awins else 0 end,
    'place', case when p.wins + p.losses > 0 then (select count(*) + 1 from public.sq_players q where q.wins + q.losses > 0 and (q.rp > p.rp or q.rp = p.rp and q.reached < p.reached)) end) from public.sq_players p where p.user_id = p_who $$;

-- my numbers, three teams of about the same points, and the last fights against my team
create or replace function public.sq_arena()
returns json language plpgsql security definer set search_path = public as $$
declare me int;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  select rp into me from public.sq_players where user_id = auth.uid();
  if not found then return json_build_object('ok', false, 'error', 'no_save'); end if;
  return json_build_object('ok', true, 'me', public.sq_me(auth.uid()),
    'foes', (select coalesce(json_agg(json_build_object('id', f.user_id, 'name', f.username, 'rp', f.rp, 'team', f.team) order by f.rp desc), '[]') from (
      select z.user_id, z.username, z.rp, public.sq_team(z.save) team from (select p.user_id, r.username, p.rp, p.save from public.sq_players p join public.profiles r on r.id = p.user_id
        where p.user_id <> auth.uid() and jsonb_array_length(p.save->'team') = 3 and abs(p.rp - me) <= 600 order by abs(p.rp - me) + random() * 150 limit 3) z) f),
    'log', (select coalesce(json_agg(json_build_object('name', r.username, 'held', g.state = 'lost', 'at', g.made) order by g.made desc), '[]') from (select * from public.sq_games where b = auth.uid() and state <> 'live' order by made desc limit 5) g join public.profiles r on r.id = g.a));
end $$;

create or replace function public.sq_top_list()
returns table (place bigint, name text, rp int, wins int, losses int, me boolean) language sql stable security definer set search_path = public as $$
  select row_number() over (order by p.rp desc, p.reached), r.username::text, p.rp, p.wins, p.losses, p.user_id is not distinct from auth.uid()
  from public.sq_players p join public.profiles r on r.id = p.user_id where p.wins + p.losses > 0 order by p.rp desc, p.reached limit 50 $$;

-- closes a fight and books the points. The caller holds the lock on the row of the game
create or replace function public.sq_close(p_id bigint, p_won boolean)
returns json language plpgsql security definer set search_path = public as $$
declare g public.sq_games; me public.sq_players; br int; pts int; many boolean; td date := (now() at time zone 'Asia/Manila')::date; aw int; tk int := 0; co int := 0;
begin
  select * into g from public.sq_games where id = p_id;
  perform 1 from public.sq_players where user_id in (g.a, g.b) order by user_id for update;
  select * into me from public.sq_players where user_id = g.a;
  if g.b is null then pts := case when p_won then 12 else -8 end;
  else
    select rp into br from public.sq_players where user_id = g.b; br := coalesce(br, me.rp);
    pts := case when p_won then least(40, greatest(15, 25 + (br - me.rp) / 20)) else -least(25, greatest(8, 15 + (me.rp - br) / 20)) end;
    -- the same team can only be used for points five times in 24 hours
    many := (select count(*) from public.sq_games where a = g.a and b = g.b and state <> 'live' and made > now() - interval '24 hours') >= 5;
    if many then pts := 0; end if;
    if not p_won then update public.sq_players set held = held + 1, rp = rp + case when many then 0 else 3 end, reached = case when many then reached else now() end where user_id = g.b; end if;
  end if;
  if pts < 0 and me.rp < 300 then pts := -((-pts + 1) / 2); end if;
  pts := greatest(pts, -me.rp);
  aw := case when me.aday = td then me.awins else 0 end;
  if p_won then aw := aw + 1; tk := case when aw <= 3 then 1 else 0 end; co := least(1200, 150 + me.rp / 3); if aw > 20 then co := 0; end if; end if;
  update public.sq_games set state = case when p_won then 'won' else 'lost' end, d = pts where id = p_id;
  update public.sq_players set rp = rp + pts, wins = wins + p_won::int, losses = losses + (not p_won)::int, aday = td, awins = aw, reached = case when pts <> 0 then now() else reached end,
    save = case when p_won then jsonb_set(jsonb_set(save, '{tk}', to_jsonb(sq_n(save->'tk', 0, 1000000) + tk)), '{co}', to_jsonb(sq_n(save->'co', 0, 100000000) + co)) else save end,
    rev = rev + p_won::int where user_id = g.a returning rev into me.rev;
  return json_build_object('ok', true, 'd', pts, 'tk', tk, 'co', co, 'nth', aw, 'rev', me.rev, 'me', public.sq_me(g.a));
end $$;

-- begins a fight. Leaving counts as lost: a fight that is still open is closed when the next one begins
create or replace function public.sq_fight(p_foe uuid default null)
returns json language plpgsql security definer set search_path = public as $$
declare g bigint; t jsonb; n text; r bigint;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  perform pg_advisory_xact_lock(hashtext('sq' || auth.uid()::text));
  perform 1 from public.sq_players where user_id = auth.uid();
  if not found or p_foe = auth.uid() then return json_build_object('ok', false, 'error', 'no_save'); end if;
  if p_foe is not null then
    select public.sq_team(p.save), r2.username into t, n from public.sq_players p join public.profiles r2 on r2.id = p.user_id where p.user_id = p_foe;
    if t is null or jsonb_array_length(t) <> 3 then return json_build_object('ok', false, 'error', 'gone'); end if;
  end if;
  for g in select id from public.sq_games where a = auth.uid() and state = 'live' for update loop perform public.sq_close(g, false); end loop;
  insert into public.sq_games (a, b) values (auth.uid(), p_foe) returning id into g;
  select rev into r from public.sq_players where user_id = auth.uid();
  return json_build_object('ok', true, 'id', g, 'team', t, 'name', n, 'rev', r);
end $$;

create or replace function public.sq_result(p_id bigint, p_won boolean)
returns json language plpgsql security definer set search_path = public as $$
declare g public.sq_games;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  select * into g from public.sq_games where id = p_id and a = auth.uid() for update;
  if not found or g.state <> 'live' then return json_build_object('ok', false, 'error', 'closed'); end if;
  if p_won and g.made > now() - interval '10 seconds' then return json_build_object('ok', false, 'error', 'too_fast'); end if;
  return public.sq_close(p_id, coalesce(p_won, false) and g.made > now() - interval '2 hours');
end $$;

-- ---------- who may call what ----------
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('sq_n','sq_spent','sq_has','sq_one','sq_won','sq_merge','sq_worth','sq_top','sq_fair','sq_team','sq_load','sq_start','sq_store','sq_pull','sq_me','sq_arena','sq_top_list','sq_close','sq_fight','sq_result') loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
end $$;
grant execute on function public.sq_load(bigint), public.sq_start(jsonb), public.sq_store(jsonb, bigint, boolean), public.sq_pull(int, bigint), public.sq_arena(), public.sq_fight(uuid), public.sq_result(bigint, boolean) to authenticated;
grant execute on function public.sq_top_list() to anon, authenticated;
notify pgrst, 'reload schema';
