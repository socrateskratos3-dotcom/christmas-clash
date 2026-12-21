-- =====================================================================
-- Christmas Clash Idle RPG: async PvP (adds to the existing Christmas Clash Supabase project)
-- Run AFTER the original schema.sql, in Supabase > SQL Editor. Safe to run more than once.
-- Players share the same accounts (username + password) as the fighting game.
-- Fighter ids here are 1..49 (the fighter-skills CSV numbering).
-- =====================================================================

create table if not exists public.idle_teams (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  team        int[] not null,
  hp          numeric not null,
  power       numeric not null,
  speed       numeric not null,
  rating      int  not null default 1000 check (rating >= 0),
  wins        int  not null default 0,
  losses      int  not null default 0,
  last_result timestamptz not null default 'epoch',
  updated_at  timestamptz not null default now(),
  constraint idle_team_size check (array_length(team, 1) = 5),
  constraint idle_stats check (hp between 0.1 and 30 and power between 0.1 and 30 and speed between 0.1 and 30)
);
create index if not exists idle_teams_rating on public.idle_teams (rating);
alter table public.idle_teams enable row level security;
revoke all on public.idle_teams from anon, authenticated;

create or replace function public.idle_upload_team(p_team int[], p_hp numeric, p_power numeric, p_speed numeric)
returns json language plpgsql security definer set search_path = public as $$
declare r int;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    return json_build_object('ok', false, 'error', 'no_profile');
  end if;
  if p_team is null or array_length(p_team, 1) is distinct from 5
     or (select count(distinct x) from unnest(p_team) x) <> 5
     or exists (select 1 from unnest(p_team) x where x is null or x not between 1 and 49) then
    return json_build_object('ok', false, 'error', 'bad_team');
  end if;
  if p_hp is null or p_power is null or p_speed is null
     or p_hp not between 0.1 and 30 or p_power not between 0.1 and 30 or p_speed not between 0.1 and 30 then
    return json_build_object('ok', false, 'error', 'bad_stats');
  end if;
  insert into public.idle_teams (user_id, team, hp, power, speed)
  values (auth.uid(), p_team, p_hp, p_power, p_speed)
  on conflict (user_id) do update
    set team = excluded.team, hp = excluded.hp, power = excluded.power, speed = excluded.speed, updated_at = now()
  returning rating into r;
  return json_build_object('ok', true, 'rating', r);
end $$;

create or replace function public.idle_opponents(lim int default 5)
returns json language plpgsql security definer set search_path = public as $$
declare myr int;
begin
  select rating into myr from public.idle_teams where user_id = auth.uid();
  if myr is null then return json_build_object('ok', false, 'error', 'upload_team_first'); end if;
  return json_build_object('ok', true, 'rating', myr, 'opponents', coalesce((
    select json_agg(row_to_json(s)) from (
      select t.user_id as uid, p.username as name, t.team as party, t.hp, t.power, t.speed, t.rating
      from public.idle_teams t join public.profiles p on p.id = t.user_id
      where t.user_id <> auth.uid()
      order by abs(t.rating - myr), random()
      limit least(greatest(lim, 1), 10)) s), '[]'::json));
end $$;

-- Elo, zero-sum between the two players so two accounts cannot farm rating from each other.
-- The win/lose result is reported by the client (the server cannot replay JS battles), so it is
-- rate limited. Add an Edge Function that replays the seeded battle if you need real anti-cheat.
create or replace function public.idle_submit_result(p_opp uuid, p_won boolean)
returns json language plpgsql security definer set search_path = public as $$
declare me public.idle_teams; op public.idle_teams; expected numeric; d int;
begin
  select * into me from public.idle_teams where user_id = auth.uid();
  if not found then return json_build_object('ok', false, 'error', 'upload_team_first'); end if;
  if p_opp is null or p_opp = auth.uid() then return json_build_object('ok', false, 'error', 'bad_opponent'); end if;
  select * into op from public.idle_teams where user_id = p_opp;
  if not found then return json_build_object('ok', false, 'error', 'bad_opponent'); end if;
  if now() - me.last_result < interval '5 seconds' then
    return json_build_object('ok', false, 'error', 'too_fast');
  end if;
  expected := 1 / (1 + power(10, (op.rating - me.rating) / 400.0));
  d := round(24 * ((case when p_won then 1 else 0 end) - expected));
  update public.idle_teams set rating = greatest(0, rating + d), last_result = now(),
    wins = wins + (case when p_won then 1 else 0 end), losses = losses + (case when p_won then 0 else 1 end)
    where user_id = auth.uid();
  update public.idle_teams set rating = greatest(0, rating - d) where user_id = p_opp;
  return json_build_object('ok', true, 'rating', greatest(0, me.rating + d), 'delta', d);
end $$;

create or replace function public.idle_lb(lim int default 20)
returns table (rank bigint, username text, rating int, wins int, losses int)
language sql security definer set search_path = public as $$
  select rank() over (order by t.rating desc), p.username, t.rating, t.wins, t.losses
  from public.idle_teams t join public.profiles p on p.id = t.user_id
  order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

revoke execute on function public.idle_upload_team(int[], numeric, numeric, numeric) from public;
revoke execute on function public.idle_opponents(int)       from public;
revoke execute on function public.idle_submit_result(uuid, boolean) from public;
revoke execute on function public.idle_lb(int)              from public;
grant execute on function public.idle_upload_team(int[], numeric, numeric, numeric) to authenticated;
grant execute on function public.idle_opponents(int)        to authenticated;
grant execute on function public.idle_submit_result(uuid, boolean) to authenticated;
grant execute on function public.idle_lb(int)               to anon, authenticated;
