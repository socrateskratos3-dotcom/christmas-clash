-- =====================================================================
-- Christmas Clash V2: ranked mode
-- Paste this whole file into: Supabase dashboard > SQL Editor > New query > Run.
-- It is safe to run more than once. It needs schema.sql and changes nothing in it.
-- =====================================================================

-- rp: rank points. 100 points are one division, 3 divisions one rank, The Unslain starts at 2100 (names are in src/rank.js)
create table if not exists public.v2_rank (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  rp      int not null default 0 check (rp >= 0),
  peak    int not null default 0,
  wins    int not null default 0,
  losses  int not null default 0,
  streak  int not null default 0,
  reached timestamptz not null default now()      -- when these points were reached: the earlier player is placed first on a tie
);
create index if not exists v2_rank_rp on public.v2_rank (rp desc, reached);

-- one row per ranked fight. b is null against the CPU. A fight between players needs both to enter it with the same key
create table if not exists public.v2_rank_games (
  id    bigint generated always as identity primary key,
  key   text unique,
  a     uuid not null references public.profiles(id) on delete cascade,
  b     uuid references public.profiles(id) on delete cascade,
  b_in  boolean not null default false,
  a_say text check (a_say in ('w','l','v')),      -- won, lost, void (the two games stopped matching)
  b_say text check (b_say in ('w','l','v')),
  said  timestamptz,
  state text not null default 'live' check (state in ('live','done','void')),
  da    int not null default 0,                   -- points each side won or lost
  db    int not null default 0,
  made  timestamptz not null default now()
);
create index if not exists v2_rank_games_a on public.v2_rank_games (a, state, made desc);
create index if not exists v2_rank_games_b on public.v2_rank_games (b, state, made desc);

alter table public.v2_rank enable row level security;
alter table public.v2_rank_games enable row level security;
revoke all on public.v2_rank, public.v2_rank_games from anon, authenticated;

-- books one result for one player and returns the points that really changed
create or replace function public.v2_rank_add(p_who uuid, p_won boolean, p_pts int)
returns int language plpgsql security definer set search_path = public as $$
declare r public.v2_rank; n int;
begin
  insert into public.v2_rank (user_id) values (p_who) on conflict do nothing;
  select * into r from public.v2_rank where user_id = p_who for update;
  n := p_pts;
  if p_won and n > 0 and r.streak >= 2 then n := n + 5; end if;         -- third win in a row and later
  if n < 0 and r.rp < 300 then n := -((-n + 1) / 2); end if;            -- the first rank only loses half
  n := greatest(n, -r.rp);
  update public.v2_rank set rp = rp + n, peak = greatest(peak, rp + n), wins = wins + p_won::int, losses = losses + (not p_won)::int,
    streak = case when p_won then streak + 1 else 0 end, reached = case when n <> 0 then now() else reached end where user_id = p_who;
  return n;
end $$;

-- closes a fight. p_w: a, b or void. The caller holds the lock on the row
create or replace function public.v2_rank_close(p_id bigint, p_w text)
returns void language plpgsql security definer set search_path = public as $$
declare g public.v2_rank_games; ra int; rb int; gap int; win int; los int; na int; nb int := 0;
begin
  select * into g from public.v2_rank_games where id = p_id for update;
  if g.state <> 'live' then return; end if;
  if p_w = 'void' then update public.v2_rank_games set state = 'void' where id = p_id; return; end if;
  insert into public.v2_rank (user_id) select u from unnest(array[g.a, g.b]) u where u is not null order by u on conflict do nothing;
  perform 1 from public.v2_rank where user_id in (g.a, g.b) order by user_id for update;
  select rp into ra from public.v2_rank where user_id = g.a;
  if g.b is null then
    na := public.v2_rank_add(g.a, p_w = 'a', case when p_w = 'a' then case when ra < 2100 then 15 else 8 end else case when ra < 2100 then -12 else -15 end end);
  else
    select rp into rb from public.v2_rank where user_id = g.b;
    gap := case when p_w = 'a' then rb - ra else ra - rb end;           -- above 0: the winner beat a higher player
    win := least(40, greatest(15, 25 + gap / 20)); los := -least(35, greatest(10, 20 + gap / 20));
    -- friends can not feed each other points all day: from the 11th fight of the same two players in 24 hours nothing moves
    if (select count(*) from public.v2_rank_games where state = 'done' and made > now() - interval '24 hours' and ((a = g.a and b = g.b) or (a = g.b and b = g.a))) >= 10 then win := 0; los := 0; end if;
    na := public.v2_rank_add(g.a, p_w = 'a', case when p_w = 'a' then win else los end);
    nb := public.v2_rank_add(g.b, p_w = 'b', case when p_w = 'b' then win else los end);
  end if;
  update public.v2_rank_games set state = 'done', da = na, db = nb where id = p_id;
end $$;

-- what both sides said decides. p_late: the other side has had its time to answer
create or replace function public.v2_rank_judge(p_id bigint, p_late boolean)
returns void language plpgsql security definer set search_path = public as $$
declare g public.v2_rank_games; w text;
begin
  select * into g from public.v2_rank_games where id = p_id for update;
  if g.state <> 'live' then return; end if;
  if g.b is null then w := case g.a_say when 'w' then 'a' when 'l' then 'b' when 'v' then 'void' end;
  elsif not g.b_in then w := case when p_late then 'void' end;
  elsif g.a_say = 'l' and coalesce(g.b_say, 'w') = 'w' then w := 'b';
  elsif g.b_say = 'l' and coalesce(g.a_say, 'w') = 'w' then w := 'a';
  elsif g.a_say is not null and g.b_say is not null then w := 'void';   -- both say they won, or the games did not match
  elsif p_late then w := case when g.a_say = 'w' then 'a' when g.b_say = 'w' then 'b' else 'void' end;
  end if;
  if w is not null then perform public.v2_rank_close(p_id, w); end if;
end $$;

-- fights nobody finished: an answer waits 3 minutes for the other player, a CPU fight that was left counts as lost
create or replace function public.v2_rank_sweep(p_who uuid)
returns void language plpgsql security definer set search_path = public as $$
declare g record;
begin
  for g in select id, b from public.v2_rank_games where (a = p_who or b = p_who) and state = 'live'
      and (said < now() - interval '3 minutes' or made < now() - interval '30 minutes') order by id loop
    if g.b is null then perform public.v2_rank_close(g.id, 'b'); else perform public.v2_rank_judge(g.id, true); end if;
  end loop;
end $$;

create or replace function public.v2_rank_me()
returns json language plpgsql security definer set search_path = public as $$
declare r public.v2_rank;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then return json_build_object('error', 'auth'); end if;
  perform public.v2_rank_sweep(auth.uid());
  select * into r from public.v2_rank where user_id = auth.uid();
  return json_build_object('ok', true, 'rp', coalesce(r.rp, 0), 'peak', coalesce(r.peak, 0), 'wins', coalesce(r.wins, 0), 'losses', coalesce(r.losses, 0), 'streak', coalesce(r.streak, 0),
    'place', case when r.wins + r.losses > 0 then (select count(*) + 1 from public.v2_rank q where q.wins + q.losses > 0 and (q.rp > r.rp or q.rp = r.rp and q.reached < r.reached)) end);
end $$;

-- a CPU fight begins. An older CPU fight that never ended counts as lost
create or replace function public.v2_rank_cpu()
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g record; n bigint;
begin
  perform 1 from public.profiles where id = me for update;
  if not found then return json_build_object('error', 'auth'); end if;
  for g in select id from public.v2_rank_games where a = me and b is null and state = 'live' loop perform public.v2_rank_close(g.id, 'b'); end loop;
  perform public.v2_rank_sweep(me);
  insert into public.v2_rank_games (a) values (me) returning id into n;
  delete from public.v2_rank_games where a = me and b is null and state <> 'live' and made < now() - interval '30 days';
  return json_build_object('ok', true, 'id', n, 'rp', coalesce((select rp from public.v2_rank where user_id = me), 0));
end $$;

-- a fight between two players begins: both call this with the key of the fight
create or replace function public.v2_rank_vs(p_key text, p_who text)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); op uuid; g public.v2_rank_games;
begin
  if not exists (select 1 from public.profiles where id = me) then return json_build_object('error', 'auth'); end if;
  if p_key is null or p_key !~ '^[a-z0-9]{16}$' then return json_build_object('error', 'bad'); end if;
  select id into op from public.profiles where username = lower(p_who);
  if op is null or op = me then return json_build_object('error', 'bad'); end if;
  insert into public.v2_rank_games (key, a, b) values (p_key, me, op) on conflict (key) do nothing;
  select * into g from public.v2_rank_games where key = p_key for update;
  if g.a = me and g.b = op then null;
  elsif g.a = op and g.b = me then
    update public.v2_rank_games set b_in = true where id = g.id and state = 'live';
    perform public.v2_rank_judge(g.id, false);                          -- the other side may have answered already
  else return json_build_object('error', 'bad'); end if;
  return json_build_object('ok', true, 'id', g.id);
end $$;

-- the result, as this player saw it: true, false, or null when the two games stopped matching. Can be asked again until it is settled
create or replace function public.v2_rank_end(p_id bigint, p_won boolean)
returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g public.v2_rank_games; s text := case when p_won then 'w' when not p_won then 'l' else 'v' end;
begin
  select * into g from public.v2_rank_games where id = p_id and (a = me or b = me) for update;
  if not found then return json_build_object('error', 'bad'); end if;
  if g.state = 'live' then
    if g.b is null then
      if s = 'w' and g.made > now() - interval '15 seconds' then s := 'v'; end if;  -- nobody wins two rounds that fast
      update public.v2_rank_games set a_say = s, said = now() where id = p_id;
    elsif g.a = me then update public.v2_rank_games set a_say = coalesce(a_say, s), said = coalesce(said, now()) where id = p_id;
    else update public.v2_rank_games set b_say = coalesce(b_say, s), said = coalesce(said, now()) where id = p_id; end if;
    perform public.v2_rank_judge(p_id, coalesce(g.said < now() - interval '3 minutes', false));
    select * into g from public.v2_rank_games where id = p_id;
  end if;
  return json_build_object('ok', true, 'state', g.state, 'd', case when g.a = me then g.da else g.db end, 'rp', coalesce((select rp from public.v2_rank where user_id = me), 0),
    'streak', coalesce((select streak from public.v2_rank where user_id = me), 0));
end $$;

create or replace function public.v2_rank_top(lim int default 50)
returns table (rank bigint, username text, rp int, wins int, losses int)
language sql security definer set search_path = public as $$
  select row_number() over (order by r.rp desc, r.reached), p.username, r.rp, r.wins, r.losses
  from public.v2_rank r join public.profiles p on p.id = r.user_id where r.wins + r.losses > 0
  order by 1 limit least(greatest(lim, 1), 100);
$$;

revoke execute on function public.v2_rank_add(uuid, boolean, int), public.v2_rank_close(bigint, text), public.v2_rank_judge(bigint, boolean), public.v2_rank_sweep(uuid) from public, anon, authenticated;
revoke execute on function public.v2_rank_me(), public.v2_rank_cpu(), public.v2_rank_vs(text, text), public.v2_rank_end(bigint, boolean), public.v2_rank_top(int) from public, anon;
grant execute on function public.v2_rank_me(), public.v2_rank_cpu(), public.v2_rank_vs(text, text), public.v2_rank_end(bigint, boolean), public.v2_rank_top(int) to authenticated;
grant execute on function public.v2_rank_top(int) to anon;
