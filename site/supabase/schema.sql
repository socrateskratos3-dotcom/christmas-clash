-- =====================================================================
-- Christmas Clash online database (Supabase / Postgres)
-- Paste this whole file into: Supabase dashboard > SQL Editor > New query > Run.
-- It is safe to run more than once.
-- =====================================================================

-- ---------- tables ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null unique check (username ~ '^[a-z0-9_]{3,16}$'),
  wins        int  not null default 0,
  matches     int  not null default 0,
  perfects    int  not null default 0,
  imported    boolean not null default false,
  last_submit timestamptz not null default 'epoch',
  created_at  timestamptz not null default now()
);

create table if not exists public.mastery (
  user_id uuid not null references public.profiles(id) on delete cascade,
  char_id int  not null check (char_id between 0 and 48),
  xp      int  not null default 0 check (xp >= 0),
  wins    int  not null default 0,
  matches int  not null default 0,
  primary key (user_id, char_id)
);
create index if not exists mastery_char_xp on public.mastery (char_id, xp desc);

create table if not exists public.gauntlet_best (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  stage       int  not null check (stage >= 1),
  char_id     int  not null check (char_id between 0 and 48),
  updated_at  timestamptz not null default now()
);
create index if not exists gauntlet_stage on public.gauntlet_best (stage desc, updated_at);

-- Weekly boards: one row per player per week (weeks start on Monday, UTC).
create table if not exists public.weekly_stats (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  week           date not null,
  wins           int  not null default 0,
  matches        int  not null default 0,
  gauntlet_stage int  not null default 0,
  gauntlet_char  int,
  gauntlet_at    timestamptz not null default 'epoch',
  primary key (user_id, week)
);
create index if not exists weekly_wins on public.weekly_stats (week, wins desc);
create index if not exists weekly_gauntlet on public.weekly_stats (week, gauntlet_stage desc, gauntlet_at);

create or replace function public.week_start()
returns date language sql stable as $$ select (date_trunc('week', now() at time zone 'utc'))::date $$;

-- Nobody can read or write the tables directly. Everything goes through the
-- functions below, which check the rules.
alter table public.profiles       enable row level security;
alter table public.mastery        enable row level security;
alter table public.gauntlet_best  enable row level security;
alter table public.weekly_stats   enable row level security;
revoke all on public.profiles, public.mastery, public.gauntlet_best, public.weekly_stats from anon, authenticated;

-- ---------- accounts ----------
create or replace function public.username_free(name text)
returns boolean language sql security definer set search_path = public as $$
  select not exists (select 1 from public.profiles where username = lower(name));
$$;

create or replace function public.claim_username(name text)
returns text language plpgsql security definer set search_path = public as $$
declare u text := lower(trim(name));
begin
  if auth.uid() is null then return 'not_signed_in'; end if;
  if u !~ '^[a-z0-9_]{3,16}$' then return 'invalid'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then return 'already'; end if;
  insert into public.profiles (id, username) values (auth.uid(), u);
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;

create or replace function public.my_profile()
returns json language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = auth.uid();
  if not found then return null; end if;
  return json_build_object(
    'username', p.username, 'wins', p.wins, 'matches', p.matches, 'perfects', p.perfects,
    'imported', p.imported,
    'mastery', coalesce((select json_object_agg(char_id::text, xp) from public.mastery where user_id = p.id), '{}'::json),
    'gauntlet', (select json_build_object('stage', g.stage, 'char_id', g.char_id) from public.gauntlet_best g where g.user_id = p.id));
end $$;

-- One-time upload of progress a player earned offline before signing in.
create or replace function public.import_progress(xp jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare p public.profiles; k text; v int;
begin
  select * into p from public.profiles where id = auth.uid();
  if not found then return json_build_object('ok', false, 'error', 'no_profile'); end if;
  if p.imported then return json_build_object('ok', false, 'error', 'already_imported'); end if;
  for k in select jsonb_object_keys(xp) loop
    if k ~ '^[0-9]{1,2}$' and k::int between 0 and 48 then
      v := least(greatest(coalesce((xp ->> k)::int, 0), 0), 3000);
      if v > 0 then
        insert into public.mastery (user_id, char_id, xp) values (p.id, k::int, v)
        on conflict (user_id, char_id) do update set xp = greatest(public.mastery.xp, excluded.xp);
      end if;
    end if;
  end loop;
  update public.profiles set imported = true where id = p.id;
  return json_build_object('ok', true);
end $$;

-- ---------- reporting results ----------
-- XP rule (same as the game): 10 per match + 5 per round won + 30 for the win + 20 per perfect round.
create or replace function public.submit_match(mode text, team int[], won boolean, rounds_won int, perfects int)
returns json language plpgsql security definer set search_path = public as $$
declare p public.profiles; cid int; gain int; res jsonb := '{}'::jsonb; newxp int;
begin
  select * into p from public.profiles where id = auth.uid();
  if not found then return json_build_object('ok', false, 'error', 'no_profile'); end if;
  if mode not in ('cpu', 'gauntlet', 'online') then return json_build_object('ok', false, 'error', 'bad_mode'); end if;
  if team is null or array_length(team, 1) not between 1 and 2 then return json_build_object('ok', false, 'error', 'bad_team'); end if;
  if rounds_won not between 0 and 2 or perfects not between 0 and 2 or perfects > rounds_won
     or (won and rounds_won < 2) then
    return json_build_object('ok', false, 'error', 'bad_result');
  end if;
  if now() - p.last_submit < interval '15 seconds' then
    return json_build_object('ok', false, 'error', 'too_fast');
  end if;
  gain := 10 + rounds_won * 5 + (case when won then 30 else 0 end) + perfects * 20;
  foreach cid in array team loop
    if cid not between 0 and 48 then return json_build_object('ok', false, 'error', 'bad_team'); end if;
    insert into public.mastery (user_id, char_id, xp, wins, matches)
      values (p.id, cid, gain, (case when won then 1 else 0 end), 1)
    on conflict (user_id, char_id) do update
      set xp = least(public.mastery.xp + gain, 100000),
          wins = public.mastery.wins + (case when won then 1 else 0 end),
          matches = public.mastery.matches + 1
    returning xp into newxp;
    res := res || jsonb_build_object(cid::text, newxp);
  end loop;
  update public.profiles
     set wins = wins + (case when won then 1 else 0 end), matches = matches + 1,
         perfects = public.profiles.perfects + submit_match.perfects, last_submit = now()
   where public.profiles.id = p.id;
  insert into public.weekly_stats (user_id, week, wins, matches)
    values (p.id, public.week_start(), (case when won then 1 else 0 end), 1)
  on conflict (user_id, week) do update
    set wins = public.weekly_stats.wins + excluded.wins, matches = public.weekly_stats.matches + 1;
  return json_build_object('ok', true, 'gain', gain, 'xp', res);
end $$;

-- Gauntlet: remembers each player's best stage. A new best may only be a few stages
-- above the old one, and not faster than ~12 seconds per stage.
create or replace function public.submit_gauntlet(char_id int, stage int)
returns json language plpgsql security definer set search_path = public as $$
declare p public.profiles; g public.gauntlet_best; w public.weekly_stats;
begin
  select * into p from public.profiles where id = auth.uid();
  if not found then return json_build_object('ok', false, 'error', 'no_profile'); end if;
  if char_id not between 0 and 48 or stage not between 1 and 999 then
    return json_build_object('ok', false, 'error', 'bad_value');
  end if;
  -- this week's best (same rules: a few stages at a time, not faster than ~12 s per stage)
  select * into w from public.weekly_stats where user_id = p.id and week = public.week_start();
  if not found then
    if stage <= 3 then
      insert into public.weekly_stats (user_id, week, gauntlet_stage, gauntlet_char, gauntlet_at)
        values (p.id, public.week_start(), stage, char_id, now());
    end if;
  elsif stage > w.gauntlet_stage and stage <= w.gauntlet_stage + 3
        and now() - w.gauntlet_at >= make_interval(secs => (stage - w.gauntlet_stage) * 12) then
    update public.weekly_stats
       set gauntlet_stage = submit_gauntlet.stage, gauntlet_char = submit_gauntlet.char_id, gauntlet_at = now()
     where user_id = p.id and week = public.week_start();
  end if;
  select * into g from public.gauntlet_best where user_id = p.id;
  if not found then
    if stage > 3 then return json_build_object('ok', false, 'error', 'too_big_jump'); end if;
    insert into public.gauntlet_best (user_id, stage, char_id) values (p.id, stage, char_id);
    return json_build_object('ok', true, 'best', stage);
  end if;
  if stage <= g.stage then return json_build_object('ok', true, 'best', g.stage); end if;
  if stage > g.stage + 3 then return json_build_object('ok', false, 'error', 'too_big_jump'); end if;
  if now() - g.updated_at < make_interval(secs => (stage - g.stage) * 12) then
    return json_build_object('ok', false, 'error', 'too_fast');
  end if;
  update public.gauntlet_best set stage = submit_gauntlet.stage, char_id = submit_gauntlet.char_id, updated_at = now()
   where user_id = p.id;
  return json_build_object('ok', true, 'best', stage);
end $$;

-- ---------- leaderboards (anyone can read; only usernames and numbers are shown) ----------
create or replace function public.lb_wins(lim int default 20)
returns table (rank bigint, username text, wins int, matches int)
language sql security definer set search_path = public as $$
  select rank() over (order by wins desc, matches asc), username, wins, matches
  from public.profiles where wins > 0 order by 1, username limit least(greatest(lim, 1), 100);
$$;

create or replace function public.lb_mastery_total(lim int default 20)
returns table (rank bigint, username text, total_xp bigint, mastered int)
language sql security definer set search_path = public as $$
  select rank() over (order by sum(m.xp) desc), p.username, sum(m.xp)::bigint, count(*) filter (where m.xp >= 300)::int
  from public.mastery m join public.profiles p on p.id = m.user_id
  group by p.id, p.username order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

create or replace function public.lb_mastery_char(cid int, lim int default 20)
returns table (rank bigint, username text, xp int, wins int)
language sql security definer set search_path = public as $$
  select rank() over (order by m.xp desc), p.username, m.xp, m.wins
  from public.mastery m join public.profiles p on p.id = m.user_id
  where m.char_id = cid and m.xp > 0 order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

create or replace function public.lb_gauntlet(lim int default 20)
returns table (rank bigint, username text, stage int, char_id int)
language sql security definer set search_path = public as $$
  select rank() over (order by g.stage desc, g.updated_at asc), p.username, g.stage, g.char_id
  from public.gauntlet_best g join public.profiles p on p.id = g.user_id
  order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

create or replace function public.lb_wins_week(lim int default 20)
returns table (rank bigint, username text, wins int, matches int)
language sql security definer set search_path = public as $$
  select rank() over (order by w.wins desc, w.matches asc), p.username, w.wins, w.matches
  from public.weekly_stats w join public.profiles p on p.id = w.user_id
  where w.week = public.week_start() and w.wins > 0
  order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

create or replace function public.lb_gauntlet_week(lim int default 20)
returns table (rank bigint, username text, stage int, char_id int)
language sql security definer set search_path = public as $$
  select rank() over (order by w.gauntlet_stage desc, w.gauntlet_at asc), p.username, w.gauntlet_stage, w.gauntlet_char
  from public.weekly_stats w join public.profiles p on p.id = w.user_id
  where w.week = public.week_start() and w.gauntlet_stage > 0
  order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

-- ---------- who may call what ----------
revoke execute on all functions in schema public from public;
grant execute on function public.username_free(text)                   to anon, authenticated;
grant execute on function public.lb_wins(int)                          to anon, authenticated;
grant execute on function public.lb_mastery_total(int)                 to anon, authenticated;
grant execute on function public.lb_mastery_char(int, int)             to anon, authenticated;
grant execute on function public.lb_gauntlet(int)                      to anon, authenticated;
grant execute on function public.lb_wins_week(int)                     to anon, authenticated;
grant execute on function public.lb_gauntlet_week(int)                 to anon, authenticated;
grant execute on function public.claim_username(text)                  to authenticated;
grant execute on function public.my_profile()                          to authenticated;
grant execute on function public.import_progress(jsonb)                to authenticated;
grant execute on function public.submit_match(text, int[], boolean, int, int) to authenticated;
grant execute on function public.submit_gauntlet(int, int)             to authenticated;

-- =====================================================================
-- v2: who is online, Quick Match, online Win/Loss and online match history
-- Safe to run again. Run the WHOLE file in the Supabase SQL Editor.
-- =====================================================================
create table if not exists public.presence (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  status    text not null default 'menu',
  last_seen timestamptz not null default now()
);
create table if not exists public.mm_queue (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  room       text not null,
  created_at timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
-- each player reports their own result; a match counts once both reports agree
create table if not exists public.online_reports (
  match_key  text not null,
  reporter   uuid not null references public.profiles(id) on delete cascade,
  opponent   uuid not null references public.profiles(id) on delete cascade,
  my_char    int  not null,
  opp_char   int  not null,
  won        boolean not null,
  my_rounds  int  not null,
  opp_rounds int  not null,
  created_at timestamptz not null default now(),
  primary key (match_key, reporter)
);
create table if not exists public.online_matches (
  match_key     text primary key,
  played_at     timestamptz not null default now(),
  winner        uuid references public.profiles(id) on delete cascade,
  loser         uuid references public.profiles(id) on delete cascade,
  winner_char   int not null,
  loser_char    int not null,
  winner_rounds int not null,
  loser_rounds  int not null
);
create index if not exists om_played on public.online_matches (played_at desc);
create index if not exists om_winner on public.online_matches (winner, played_at desc);
create index if not exists om_loser  on public.online_matches (loser, played_at desc);
create index if not exists orep_reporter on public.online_reports (reporter, created_at desc);

alter table public.presence       enable row level security;
alter table public.mm_queue       enable row level security;
alter table public.online_reports enable row level security;
alter table public.online_matches enable row level security;
revoke all on public.presence, public.mm_queue, public.online_reports, public.online_matches from anon, authenticated;

-- ---------- who is online ----------
create or replace function public.heartbeat(st text default 'menu')
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid()) then return false; end if;
  if st not in ('menu','queue','lobby','playing') then st := 'menu'; end if;
  insert into public.presence (user_id, status, last_seen) values (auth.uid(), st, now())
  on conflict (user_id) do update set status = excluded.status, last_seen = now();
  return true;
end $$;

create or replace function public.online_players()
returns table (username text, status text)
language sql security definer set search_path = public as $$
  select p.username, o.status from public.presence o join public.profiles p on p.id = o.user_id
  where o.last_seen > now() - interval '75 seconds'
  order by (o.status = 'queue') desc, p.username limit 200;
$$;

-- ---------- Quick Match ----------
-- The caller opens a room first, then asks for a match. If someone is already
-- waiting, the caller gets THEIR room (join as guest). If not, the caller is
-- put in the queue with their own room (host and wait).
create or replace function public.quick_match(room text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then return json_build_object('role','error','msg','Sign in first'); end if;
  if room !~ '^[A-Z0-9]{5,8}$' then return json_build_object('role','error','msg','Bad room code'); end if;
  perform pg_advisory_xact_lock(771001);
  delete from public.mm_queue where last_seen < now() - interval '30 seconds';
  delete from public.mm_queue where user_id = me;
  select q.user_id, q.room, p.username into r
    from public.mm_queue q join public.profiles p on p.id = q.user_id
    order by q.created_at limit 1;
  if found then
    delete from public.mm_queue where user_id = r.user_id;
    insert into public.presence (user_id, status) values (me, 'lobby')
      on conflict (user_id) do update set status = 'lobby', last_seen = now();
    update public.presence set status = 'lobby' where user_id = r.user_id;
    return json_build_object('role','guest','room',r.room,'opponent',r.username);
  end if;
  insert into public.mm_queue (user_id, room) values (me, room);
  insert into public.presence (user_id, status) values (me, 'queue')
    on conflict (user_id) do update set status = 'queue', last_seen = now();
  return json_build_object('role','host','room',room);
end $$;

create or replace function public.qm_keep()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.mm_queue set last_seen = now() where user_id = auth.uid();
  return found;
end $$;

create or replace function public.cancel_quick_match()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from public.mm_queue where user_id = auth.uid();
  return true;
end $$;

-- ---------- online results ----------
create or replace function public.submit_online_result(match_key text, opponent text, my_char int, opp_char int,
                                                       won boolean, my_rounds int, opp_rounds int)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); op uuid; o public.online_reports;
begin
  if me is null then return 'auth'; end if;
  if match_key !~ '^[A-Za-z0-9]{8,40}$' then return 'bad_key'; end if;
  if my_char not between 0 and 48 or opp_char not between 0 and 48
     or my_rounds not between 0 and 3 or opp_rounds not between 0 and 3 then return 'bad_data'; end if;
  select id into op from public.profiles where username = lower(opponent);
  if op is null or op = me then return 'no_opponent'; end if;
  if exists (select 1 from public.online_reports where reporter = me and created_at > now() - interval '10 seconds') then return 'too_fast'; end if;
  insert into public.online_reports (match_key, reporter, opponent, my_char, opp_char, won, my_rounds, opp_rounds)
    values (match_key, me, op, my_char, opp_char, won, my_rounds, opp_rounds)
  on conflict do nothing;
  select * into o from public.online_reports r where r.match_key = submit_online_result.match_key and r.reporter = op and r.opponent = me;
  if not found then return 'pending'; end if;
  if o.won = won or o.my_char <> opp_char or o.opp_char <> my_char then return 'disputed'; end if;
  insert into public.online_matches (match_key, winner, loser, winner_char, loser_char, winner_rounds, loser_rounds)
    values (match_key,
            case when won then me else op end, case when won then op else me end,
            case when won then my_char else opp_char end, case when won then opp_char else my_char end,
            case when won then my_rounds else opp_rounds end, case when won then opp_rounds else my_rounds end)
  on conflict do nothing;
  delete from public.online_reports where created_at < now() - interval '7 days';
  return 'confirmed';
end $$;

-- Online Win/Loss board (wk = true: this week only)
create or replace function public.lb_online(lim int default 20, wk boolean default false)
returns table (rank bigint, username text, wins bigint, losses bigint)
language sql security definer set search_path = public as $$
  with m as (select * from public.online_matches
             where not wk or played_at >= (public.week_start()::timestamp at time zone 'utc')),
  t as (select u, sum(w) w, sum(l) l from (
          select winner u, 1 w, 0 l from m union all select loser u, 0 w, 1 l from m) x
        where u is not null group by u)
  select rank() over (order by t.w desc, t.l asc), p.username, t.w, t.l
  from t join public.profiles p on p.id = t.u
  order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

-- Recent online matches. mine = true: only the signed-in player's matches.
create or replace function public.online_history(lim int default 20, mine boolean default false)
returns table (played_at timestamptz, winner text, loser text, winner_char int, loser_char int, winner_rounds int, loser_rounds int)
language sql security definer set search_path = public as $$
  select m.played_at, pw.username, pl.username, m.winner_char, m.loser_char, m.winner_rounds, m.loser_rounds
  from public.online_matches m
  join public.profiles pw on pw.id = m.winner join public.profiles pl on pl.id = m.loser
  where not mine or (auth.uid() is not null and auth.uid() in (m.winner, m.loser))
  order by m.played_at desc limit least(greatest(lim, 1), 100);
$$;

revoke execute on all functions in schema public from public;
grant execute on function public.username_free(text)                   to anon, authenticated;
grant execute on function public.lb_wins(int)                          to anon, authenticated;
grant execute on function public.lb_mastery_total(int)                 to anon, authenticated;
grant execute on function public.lb_mastery_char(int, int)             to anon, authenticated;
grant execute on function public.lb_gauntlet(int)                      to anon, authenticated;
grant execute on function public.lb_wins_week(int)                     to anon, authenticated;
grant execute on function public.lb_gauntlet_week(int)                 to anon, authenticated;
grant execute on function public.claim_username(text)                  to authenticated;
grant execute on function public.my_profile()                          to authenticated;
grant execute on function public.import_progress(jsonb)                to authenticated;
grant execute on function public.submit_match(text, int[], boolean, int, int) to authenticated;
grant execute on function public.submit_gauntlet(int, int)             to authenticated;
grant execute on function public.online_players()                      to anon, authenticated;
grant execute on function public.lb_online(int, boolean)               to anon, authenticated;
grant execute on function public.online_history(int, boolean)          to anon, authenticated;
grant execute on function public.heartbeat(text)                       to authenticated;
grant execute on function public.quick_match(text)                     to authenticated;
grant execute on function public.qm_keep()                             to authenticated;
grant execute on function public.cancel_quick_match()                  to authenticated;
grant execute on function public.submit_online_result(text, text, int, int, boolean, int, int) to authenticated;
