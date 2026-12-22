-- Bombardo · cuentas en Supabase
-- Pégalo en Supabase → SQL Editor → New query → Run. Se puede ejecutar varias veces

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text check (char_length(username) between 1 and 10),
  color smallint not null default 0 check (color between 0 and 5),
  -- { battles, wins, points, campaigns, cleared }
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object' and length(stats::text) < 500),
  updated_at timestamptz not null default now()
);

-- Cada persona solo puede ver, crear y cambiar su propia fila
alter table public.profiles enable row level security;

drop policy if exists "perfil: ver el mío" on public.profiles;
create policy "perfil: ver el mío" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "perfil: crear el mío" on public.profiles;
create policy "perfil: crear el mío" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "perfil: cambiar el mío" on public.profiles;
create policy "perfil: cambiar el mío" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
