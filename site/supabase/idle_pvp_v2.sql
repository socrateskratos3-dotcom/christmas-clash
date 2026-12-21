-- =====================================================================
-- Idle RPG PvP v2: players fight each other's SAVED BUILDS (levels, tiers, gear stats), online or offline.
-- Run AFTER idle_pvp.sql, in Supabase > SQL Editor. Safe to run more than once.
-- The client uploads the build automatically when you are signed in. No team codes needed.
-- =====================================================================

alter table public.idle_teams add column if not exists build jsonb;
alter table public.idle_teams add column if not exists score numeric not null default 0;

-- Validates and stores a build: { "v":1, "score":n, "heroes":[ {id,lv,tier,hp,power,speed,mods?} x5 ] }
create or replace function public.idle_save_build(p_build jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare h jsonb; ids int[] := '{}'; i int; s numeric; r int; ahp numeric := 0; apw numeric := 0; asp numeric := 0; m jsonb; k text; v jsonb;
begin
  if not exists (select 1 from public.profiles where id = auth.uid()) then
    return json_build_object('ok', false, 'error', 'no_profile');
  end if;
  if p_build is null or jsonb_typeof(p_build) <> 'object' or jsonb_typeof(p_build->'heroes') <> 'array'
     or jsonb_array_length(p_build->'heroes') <> 5 then
    return json_build_object('ok', false, 'error', 'bad_build');
  end if;
  if length(p_build::text) > 6000 then return json_build_object('ok', false, 'error', 'too_big'); end if;
  s := coalesce((p_build->>'score')::numeric, 0);
  if s < 0 or s > 1e9 then return json_build_object('ok', false, 'error', 'bad_score'); end if;
  for i in 0..4 loop
    h := (p_build->'heroes')->i;
    if jsonb_typeof(h) <> 'object'
       or (h->>'id') is null or (h->>'id')::int not between 1 and 49
       or (h->>'lv') is null or (h->>'lv')::int not between 1 and 500
       or (h->>'hp') is null or (h->>'hp')::numeric not between 0.1 and 60
       or (h->>'power') is null or (h->>'power')::numeric not between 0.1 and 60
       or (h->>'speed') is null or (h->>'speed')::numeric not between 0.5 and 5 then
      return json_build_object('ok', false, 'error', 'bad_hero');
    end if;
    ids := ids || (h->>'id')::int;
    ahp := ahp + (h->>'hp')::numeric / 5; apw := apw + (h->>'power')::numeric / 5; asp := asp + (h->>'speed')::numeric / 5;
    m := h->'mods';
    if m is not null and jsonb_typeof(m) = 'object' then
      for k, v in select * from jsonb_each(m) loop
        if k not in ('dr','evade','crit','critDmg','pen','boss','first','survive','lowHp','selfLow','extra','lowDr') then
          return json_build_object('ok', false, 'error', 'bad_mods');
        end if;
        if jsonb_typeof(v) = 'number' and ((v#>>'{}')::numeric < 0 or (v#>>'{}')::numeric > 3) then
          return json_build_object('ok', false, 'error', 'bad_mods');
        end if;
      end loop;
    end if;
  end loop;
  if (select count(distinct x) from unnest(ids) x) <> 5 then return json_build_object('ok', false, 'error', 'bad_team'); end if;
  ahp := least(greatest(ahp, 0.1), 30); apw := least(greatest(apw, 0.1), 30); asp := least(greatest(asp, 0.1), 30);
  insert into public.idle_teams (user_id, team, hp, power, speed, build, score)
  values (auth.uid(), ids, ahp, apw, asp, p_build, s)
  on conflict (user_id) do update
    set team = excluded.team, hp = excluded.hp, power = excluded.power, speed = excluded.speed,
        build = excluded.build, score = excluded.score, updated_at = now()
  returning rating into r;
  return json_build_object('ok', true, 'rating', r);
end $$;

-- Opponents near your rating, with their saved builds (offline players included).
create or replace function public.idle_opponents(lim int default 5)
returns json language plpgsql security definer set search_path = public as $$
declare myr int;
begin
  select rating into myr from public.idle_teams where user_id = auth.uid();
  if myr is null then return json_build_object('ok', false, 'error', 'upload_team_first'); end if;
  return json_build_object('ok', true, 'rating', myr, 'opponents', coalesce((
    select json_agg(row_to_json(s)) from (
      select t.user_id as uid, p.username as name, t.team as party, t.hp, t.power, t.speed, t.rating, t.build
      from public.idle_teams t join public.profiles p on p.id = t.user_id
      where t.user_id <> auth.uid() and t.build is not null
      order by abs(t.rating - myr), random()
      limit least(greatest(lim, 1), 10)) s), '[]'::json));
end $$;

-- Any single player's saved build, for challenging someone from the leaderboard.
create or replace function public.idle_get_build(p_uid uuid)
returns json language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if auth.uid() is null then return json_build_object('ok', false, 'error', 'sign_in'); end if;
  select t.user_id as uid, p.username as name, t.team as party, t.hp, t.power, t.speed, t.rating, t.build
    into o from public.idle_teams t join public.profiles p on p.id = t.user_id where t.user_id = p_uid and t.build is not null;
  if not found or p_uid = auth.uid() then return json_build_object('ok', false, 'error', 'bad_opponent'); end if;
  return json_build_object('ok', true, 'opponent', row_to_json(o));
end $$;

drop function if exists public.idle_lb(int);
create or replace function public.idle_lb(lim int default 20)
returns table (rank bigint, uid uuid, username text, rating int, wins int, losses int, score numeric, team int[])
language sql security definer set search_path = public as $$
  select rank() over (order by t.rating desc), t.user_id, p.username, t.rating, t.wins, t.losses, t.score, t.team
  from public.idle_teams t join public.profiles p on p.id = t.user_id
  order by 1, p.username limit least(greatest(lim, 1), 100);
$$;

revoke execute on function public.idle_save_build(jsonb) from public;
revoke execute on function public.idle_get_build(uuid) from public;
revoke execute on function public.idle_opponents(int) from public;
revoke execute on function public.idle_lb(int) from public;
grant execute on function public.idle_save_build(jsonb) to authenticated;
grant execute on function public.idle_get_build(uuid) to authenticated;
grant execute on function public.idle_opponents(int) to authenticated;
grant execute on function public.idle_lb(int) to anon, authenticated;
