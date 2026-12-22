-- Bombardo · perfil de cada jugador en la cuenta V3D1
-- El registro (auth.users) es uno solo para todos los juegos de V3D1, así que esto va en el mismo
-- proyecto de Supabase que ParesPeste. Solo añade la tabla de Bombardo: no toca nada de los demás
-- Pégalo en Supabase → SQL Editor → New query → Run. Se puede ejecutar varias veces

create table if not exists public.bombardo_profiles (
  id uuid primary key references auth.users on delete cascade,
  username text check (char_length(username) between 1 and 10),
  color smallint not null default 0 check (color between 0 and 7),
  -- { battles, wins, points, campaigns, cleared }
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

revoke all on public.bombardo_profiles from anon, authenticated;
grant select, insert, update on public.bombardo_profiles to authenticated;
