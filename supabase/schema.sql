-- Bombardo · perfil de cada jugador en la cuenta V3D1
-- El registro (auth.users) es uno solo para todos los juegos de V3D1, así que esto va en el mismo
-- proyecto de Supabase que ParesPeste. Solo añade lo de Bombardo: no toca nada de los demás
-- Pégalo en Supabase → SQL Editor → New query → Run. Se puede ejecutar varias veces

create table if not exists public.bombardo_profiles (
  id uuid primary key references auth.users on delete cascade,
  username text check (char_length(username) between 1 and 10),
  color smallint not null default 0 check (color between 0 and 7),
  -- { battles, wins, points, campaigns, cleared, level }: solo lo cambia bombardo_save
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object' and length(stats::text) < 500),
  updated_at timestamptz not null default now()
);

-- Cada persona solo puede ver, crear y cambiar su propia fila
alter table public.bombardo_profiles enable row level security;

drop policy if exists "bombardo: ver el mío" on public.bombardo_profiles;
create policy "bombardo: ver el mío" on public.bombardo_profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "bombardo: crear el mío" on public.bombardo_profiles;
create policy "bombardo: crear el mío" on public.bombardo_profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "bombardo: cambiar el mío" on public.bombardo_profiles;
create policy "bombardo: cambiar el mío" on public.bombardo_profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Cada quien elige su nombre y su color, pero no toca su marcador
revoke all on public.bombardo_profiles from anon, authenticated;
grant select on public.bombardo_profiles to authenticated;
grant insert (id, username, color, updated_at), update (id, username, color, updated_at)
  on public.bombardo_profiles to authenticated;

-- ----- resultados: los anota el servidor de las partidas, nunca el navegador -----

-- Un renglón por persona y partida: de aquí saldrán los rankings por semana o por modo
create table if not exists public.bombardo_results (
  match_id uuid not null,
  player uuid not null references public.bombardo_profiles on delete cascade,
  mode text not null check (mode in ('pvp', 'war', 'teams', 'coop')),
  won boolean not null,
  points integer not null check (points between 0 and 1000),
  level smallint not null default 0 check (level between 0 and 1000),
  played_at timestamptz not null default now(),
  primary key (match_id, player)
);
create index if not exists bombardo_results_player on public.bombardo_results (player, played_at desc);
create index if not exists bombardo_results_recent on public.bombardo_results (played_at desc);

-- Huella (SHA-256) del secreto RESULTS_KEY que tiene el servidor. El secreto no se guarda aquí:
--   insert into public.bombardo_private (key_hash) values ('LA HUELLA')
--   on conflict (only_row) do update set key_hash = excluded.key_hash;
create table if not exists public.bombardo_private (
  only_row boolean primary key default true check (only_row),
  key_hash text not null
);

-- Sin políticas ni permisos: nadie las lee ni escribe desde fuera
alter table public.bombardo_results enable row level security;
alter table public.bombardo_private enable row level security;
revoke all on public.bombardo_results, public.bombardo_private from anon, authenticated;

-- Guarda los resultados de una partida y los suma al marcador de cada quien. Repetirla no suma dos veces
create or replace function public.bombardo_save(secret text, match_id uuid, results jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare saved integer;
begin
  if not exists (
    select 1 from public.bombardo_private p
    where p.key_hash = encode(sha256(convert_to(coalesce(secret, ''), 'UTF8')), 'hex')
  ) then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  with fresh as (
    insert into public.bombardo_results (match_id, player, mode, won, points, level)
    select bombardo_save.match_id, r.player, r.mode, r.won, r.points, r.level
    from jsonb_to_recordset(results) as r(player uuid, mode text, won boolean, points integer, level smallint)
    -- quien aún no termina su perfil de Bombardo no tiene dónde sumar
    where exists (select 1 from public.bombardo_profiles b where b.id = r.player)
    on conflict do nothing
    returning player, mode, won, points, level
  )
  update public.bombardo_profiles b
  set stats = b.stats || jsonb_build_object(
    'battles', coalesce((b.stats->>'battles')::integer, 0) + (f.mode <> 'coop')::integer,
    'wins', coalesce((b.stats->>'wins')::integer, 0) + (f.won and f.mode <> 'coop')::integer,
    'points', coalesce((b.stats->>'points')::integer, 0) + f.points,
    'campaigns', coalesce((b.stats->>'campaigns')::integer, 0) + (f.mode = 'coop')::integer,
    'cleared', coalesce((b.stats->>'cleared')::integer, 0) + (f.won and f.mode = 'coop')::integer,
    'level', greatest(coalesce((b.stats->>'level')::integer, 0), f.level)
  )
  from fresh f where b.id = f.player;
  get diagnostics saved = row_count;
  return saved;
end $$;
revoke all on function public.bombardo_save(text, uuid, jsonb) from public;
grant execute on function public.bombardo_save(text, uuid, jsonb) to anon, authenticated;
