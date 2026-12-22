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

-- Colores del uniforme, #rrggbb. `color` es de antes: el puesto en una paleta de 8 (se usa si falta main_color)
alter table public.bombardo_profiles
  add column if not exists main_color text check (main_color ~ '^#[0-9a-f]{6}$'),
  add column if not exists second_color text check (second_color ~ '^#[0-9a-f]{6}$');

-- Monedas, cosméticos y retos: solo los cambian las funciones de abajo
alter table public.bombardo_profiles
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists bio text check (char_length(bio) <= 120),
  -- perfil público: con false, los demás solo ven el nombre en el ranking
  add column if not exists open boolean not null default true,
  add column if not exists coins integer not null default 150 check (coins >= 0),
  add column if not exists owned text[] not null default '{}',
  -- { skin, bomb, fire, face, frame, card, title }: clave de lo que lleva puesto
  add column if not exists equipped jsonb not null default '{}'::jsonb,
  add column if not exists claimed text[] not null default '{}',
  -- registro diario
  add column if not exists checkin_on date,
  add column if not exists checkin_days integer not null default 0,
  -- días seguidos jugando
  add column if not exists streak_on date,
  add column if not exists streak integer not null default 0,
  add column if not exists streak_best integer not null default 0,
  -- monedas ganadas jugando hoy (hay un tope diario)
  add column if not exists coins_on date,
  add column if not exists coins_today integer not null default 0,
  -- quien desarrolla el juego: tiene todos los objetos. Solo se marca a mano desde Supabase
  add column if not exists dev boolean not null default false;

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

-- Cada quien elige su nombre, sus colores y su presentación, pero no toca su marcador ni sus monedas
revoke all on public.bombardo_profiles from anon, authenticated;
grant select on public.bombardo_profiles to authenticated;
grant insert (id, username, color, main_color, second_color, bio, open, updated_at),
  update (id, username, color, main_color, second_color, bio, open, updated_at)
  on public.bombardo_profiles to authenticated;

-- ----- catálogo: sale de packages/engine/src/cosmetics.ts con `npm run catalog` -----

-- price: 0 lo tienen todos, null solo se gana en un reto
create table if not exists public.bombardo_items (
  id text primary key,
  price integer check (price >= 0)
);
create table if not exists public.bombardo_goals (
  id text primary key,
  metric text not null,
  goal integer not null,
  coins integer not null,
  items text[] not null default '{}'
);
alter table public.bombardo_items enable row level security;
alter table public.bombardo_goals enable row level security;
revoke all on public.bombardo_items, public.bombardo_goals from anon, authenticated;

-- <catálogo>
insert into public.bombardo_items (id, price) values
  ('skin:recluta', 0),
  ('skin:pirata', 800),
  ('skin:chef', 800),
  ('skin:vikingo', 800),
  ('skin:buzo', 2000),
  ('skin:samurai', 2000),
  ('skin:esqueleto', 2000),
  ('skin:robot', 5000),
  ('skin:caballero', 5000),
  ('bomb:clasica', 0),
  ('bomb:cobalto', 150),
  ('bomb:rubi', 150),
  ('bomb:toxica', 400),
  ('bomb:amatista', 400),
  ('bomb:chicle', 400),
  ('bomb:marfil', 1000),
  ('bomb:veterana', null),
  ('bomb:calavera', 400),
  ('bomb:calabaza', 400),
  ('bomb:dinamita', 400),
  ('bomb:barril', 400),
  ('bomb:regalo', 400),
  ('bomb:corazon', 400),
  ('bomb:despertador', 1000),
  ('bomb:disco', 1000),
  ('bomb:hielo', 1000),
  ('bomb:lava', 1000),
  ('bomb:ojo', 1000),
  ('bomb:globo', 1000),
  ('bomb:cabeza-robot', 2500),
  ('bomb:planeta', 2500),
  ('bomb:dragon', 2500),
  ('bomb:real', null),
  ('fire:clasica', 0),
  ('fire:hielo', 150),
  ('fire:toxico', 150),
  ('fire:rosa', 400),
  ('fire:violeta', 400),
  ('fire:sangre', 400),
  ('fire:menta', 1000),
  ('fire:sombra', 1000),
  ('fire:neon', 2500),
  ('fire:oro', null),
  ('fire:eclipse', null),
  ('fire:agua', 400),
  ('fire:slime', 400),
  ('fire:caramelo', 400),
  ('fire:palomitas', 400),
  ('fire:burbujas', 400),
  ('fire:confeti', 1000),
  ('fire:flores', 1000),
  ('fire:tinta', 1000),
  ('fire:cristal', 1000),
  ('fire:rayo', 2500),
  ('fire:galaxia', 2500),
  ('fire:pixel', 2500),
  ('emote:bombas', 0),
  ('emote:punos', 0),
  ('emote:trofeo', 0),
  ('emote:puntos', 0),
  ('emote:risa', 150),
  ('emote:enojo', 150),
  ('emote:llanto', 150),
  ('emote:susto', 150),
  ('emote:guino', 150),
  ('emote:amor', 400),
  ('emote:genial', 400),
  ('emote:mareo', 400),
  ('emote:chamuscado', 400),
  ('emote:dormido', 400),
  ('emote:bandera', 400),
  ('emote:pulgar', 400),
  ('emote:fuego', 1000),
  ('emote:fantasma', 1000),
  ('emote:corona', 1000),
  ('emote:diablo', 2500),
  ('face:recluta', 0),
  ('face:mina', 150),
  ('face:tanque', 150),
  ('face:robot', 150),
  ('face:monociclo', 150),
  ('face:bomba-oro', 1000),
  ('face:casco', 400),
  ('face:cofre', 400),
  ('face:veterano', 150),
  ('face:general', 1000),
  ('face:medica', 150),
  ('face:mecanica', 150),
  ('face:pirata', 400),
  ('face:caballero', 400),
  ('face:chef', 150),
  ('face:buzo', 400),
  ('face:androide', 1000),
  ('face:esqueleto', 400),
  ('face:zombi', 400),
  ('face:vikinga', 400),
  ('face:samurai', 1000),
  ('face:maga', 1000),
  ('face:emperatriz', 2500),
  ('face:alien', 2500),
  ('face:gato', 150),
  ('face:perro', 150),
  ('face:mapache', 150),
  ('face:mono', 150),
  ('face:panda', 400),
  ('face:zorro', 400),
  ('face:buho', 400),
  ('face:tiburon', 400),
  ('face:toro', 400),
  ('face:pulpo', 400),
  ('face:pato', 1000),
  ('face:rata', 1000),
  ('face:bomba-brava', 1000),
  ('face:llama', 1000),
  ('face:dragon', 2500),
  ('face:fenix', null),
  ('frame:simple', 0),
  ('frame:acero', 150),
  ('frame:cielo', 150),
  ('frame:selva', 150),
  ('frame:alerta', 400),
  ('frame:caramelo', 400),
  ('frame:galaxia', 1000),
  ('frame:oro', null),
  ('frame:alambre', 400),
  ('frame:mecha', 400),
  ('frame:sacos', 400),
  ('frame:madera', 400),
  ('frame:remaches', 400),
  ('frame:engranajes', 400),
  ('frame:huesos', 1000),
  ('frame:hielo', 1000),
  ('frame:llamas', 1000),
  ('frame:tentaculos', 1000),
  ('frame:cadenas', 1000),
  ('frame:rayos', 1000),
  ('frame:laurel', null),
  ('frame:dragon', 2500),
  ('frame:joyas', 2500),
  ('frame:corona', null),
  ('card:cuartel', 0),
  ('card:cielo', 150),
  ('card:selva', 150),
  ('card:vino', 150),
  ('card:alerta', 400),
  ('card:noche', 400),
  ('card:brasas', 1000),
  ('card:trinchera', 400),
  ('card:ciudad', 400),
  ('card:desierto', 400),
  ('card:nevada', 400),
  ('card:muelle', 400),
  ('card:fabrica', 1000),
  ('card:volcan', 1000),
  ('card:submarino', 1000),
  ('card:arcade', 1000),
  ('card:castillo', 1000),
  ('card:tormenta', 1000),
  ('card:selva-perdida', 1000),
  ('card:orbita', 2500),
  ('card:gran-explosion', 2500),
  ('card:tesoro', 2500),
  ('card:podio', null),
  ('title:ninguno', 0),
  ('title:mechacorta', 150),
  ('title:pies-ligeros', 150),
  ('title:sin-frenos', 150),
  ('title:manos-de-humo', 150),
  ('title:peligro-publico', 400),
  ('title:arquitecto', 400),
  ('title:rompemuros', 400),
  ('title:cabeza-caliente', 400),
  ('title:estratega', 1000),
  ('title:senor-polvora', 1000),
  ('title:intocable', 2500),
  ('title:ganador', null),
  ('title:campeon', null),
  ('title:leyenda', null),
  ('title:incansable', null),
  ('title:demoledor', null),
  ('title:chatarrero', null),
  ('title:puntual', null),
  ('title:centenario', null),
  ('title:coleccionista', null)
on conflict (id) do update set price = excluded.price;
insert into public.bombardo_goals (id, metric, goal, coins, items) values
  ('wins-1', 'wins', 1, 100, '{title:ganador}'),
  ('wins-10', 'wins', 10, 300, '{title:campeon}'),
  ('wins-50', 'wins', 50, 1000, '{frame:oro}'),
  ('wins-150', 'wins', 150, 2500, '{frame:laurel,card:podio}'),
  ('wins-500', 'wins', 500, 6000, '{title:leyenda,frame:corona,bomb:real}'),
  ('battles-5', 'battles', 5, 100, '{}'),
  ('battles-25', 'battles', 25, 300, '{title:incansable}'),
  ('battles-100', 'battles', 100, 1000, '{bomb:veterana}'),
  ('battles-300', 'battles', 300, 3000, '{face:fenix}'),
  ('points-10', 'points', 10, 100, '{}'),
  ('points-100', 'points', 100, 400, '{}'),
  ('points-500', 'points', 500, 1200, '{title:demoledor}'),
  ('points-2000', 'points', 2000, 4000, '{fire:oro}'),
  ('level-1', 'level', 1, 100, '{}'),
  ('level-3', 'level', 3, 300, '{}'),
  ('level-6', 'level', 6, 800, '{title:chatarrero}'),
  ('level-10', 'level', 10, 2000, '{fire:eclipse}'),
  ('days-3', 'days', 3, 100, '{title:puntual}'),
  ('days-7', 'days', 7, 250, '{}'),
  ('days-30', 'days', 30, 1000, '{}'),
  ('days-100', 'days', 100, 4000, '{title:centenario}'),
  ('streak-3', 'streak', 3, 150, '{}'),
  ('streak-7', 'streak', 7, 400, '{}'),
  ('streak-30', 'streak', 30, 2000, '{}'),
  ('owned-5', 'owned', 5, 150, '{}'),
  ('owned-15', 'owned', 15, 500, '{}'),
  ('owned-40', 'owned', 40, 2000, '{title:coleccionista}')
on conflict (id) do update set metric = excluded.metric, goal = excluded.goal, coins = excluded.coins, items = excluded.items;
-- </catálogo>

-- Al ejecutar esto con objetos nuevos en el catálogo, también le llegan a quien desarrolla
update public.bombardo_profiles p
  set owned = p.owned || array(select i.id from public.bombardo_items i where i.price is distinct from 0 and not i.id = any (p.owned) order by i.id)
  where p.dev;

-- El día de los registros, las rachas y el tope de monedas
create or replace function public.bombardo_today() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Bogota')::date;
$$;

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

-- Guarda los resultados de una partida, los suma al marcador de cada quien y paga las monedas (los números
-- son los de COINS, en cosmetics.ts). Repetirla no suma dos veces
create or replace function public.bombardo_save(secret text, match_id uuid, results jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  saved integer;
  today date := public.bombardo_today();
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
  ), paid as (
    select f.*,
      case when f.mode = 'coop' then case when f.won then 10 + 2 * least(f.level, 10) else 0 end
        else 15 + 5 * least(f.points, 10) + case when f.won then 20 else 0 end
      end as want
    from fresh f
  )
  update public.bombardo_profiles b
  set stats = b.stats || jsonb_build_object(
    'battles', coalesce((b.stats->>'battles')::integer, 0) + (f.mode <> 'coop')::integer,
    'wins', coalesce((b.stats->>'wins')::integer, 0) + (f.won and f.mode <> 'coop')::integer,
    'points', coalesce((b.stats->>'points')::integer, 0) + f.points,
    'campaigns', coalesce((b.stats->>'campaigns')::integer, 0) + (f.mode = 'coop')::integer,
    'cleared', coalesce((b.stats->>'cleared')::integer, 0) + (f.won and f.mode = 'coop')::integer,
    'level', greatest(coalesce((b.stats->>'level')::integer, 0), f.level)
  ),
  coins = b.coins + least(f.want, greatest(0, 600 - case when b.coins_on = today then b.coins_today else 0 end)),
  coins_today = least(600, f.want + case when b.coins_on = today then b.coins_today else 0 end),
  coins_on = today,
  streak = case b.streak_on when today then b.streak when today - 1 then b.streak + 1 else 1 end,
  streak_best = greatest(b.streak_best, case b.streak_on when today then b.streak when today - 1 then b.streak + 1 else 1 end),
  streak_on = today
  from paid f where b.id = f.player;
  get diagnostics saved = row_count;
  return saved;
end $$;
revoke all on function public.bombardo_save(text, uuid, jsonb) from public;
grant execute on function public.bombardo_save(text, uuid, jsonb) to anon, authenticated;

-- ----- tienda y retos: cada función trabaja solo con la fila de quien la llama y se la devuelve al día -----

create or replace function public.bombardo_buy(item text)
returns public.bombardo_profiles language plpgsql security definer set search_path = '' as $$
declare
  cost integer;
  me public.bombardo_profiles;
begin
  select i.price into cost from public.bombardo_items i where i.id = item and i.price > 0;
  if not found then raise exception 'Eso no está a la venta'; end if;
  -- cobrar y entregar es un solo paso: dos toques seguidos no cobran dos veces
  update public.bombardo_profiles p set coins = p.coins - cost, owned = p.owned || item
    where p.id = auth.uid() and p.coins >= cost and not item = any (p.owned)
    returning p.* into me;
  if found then return me; end if;
  select p.* into me from public.bombardo_profiles p where p.id = auth.uid();
  if not found then raise exception 'Entra con tu cuenta para comprar'; end if;
  if item = any (me.owned) then return me; end if;
  raise exception 'No te alcanzan las monedas';
end $$;

create or replace function public.bombardo_equip(item text)
returns public.bombardo_profiles language plpgsql security definer set search_path = '' as $$
declare me public.bombardo_profiles;
begin
  update public.bombardo_profiles p
    set equipped = p.equipped || jsonb_build_object(split_part(item, ':', 1), split_part(item, ':', 2))
    where p.id = auth.uid() and item not like 'emote:%'
      and exists (select 1 from public.bombardo_items i where i.id = item and (i.price = 0 or i.id = any (p.owned)))
    returning p.* into me;
  if not found then raise exception 'Todavía no tienes eso'; end if;
  return me;
end $$;

create or replace function public.bombardo_claim(goal_id text)
returns public.bombardo_profiles language plpgsql security definer set search_path = '' as $$
declare me public.bombardo_profiles;
begin
  update public.bombardo_profiles p
    set coins = p.coins + g.coins,
        claimed = p.claimed || g.id,
        owned = p.owned || array(select x from unnest(g.items) x where not x = any (p.owned))
    from public.bombardo_goals g
    where p.id = auth.uid() and g.id = goal_id and not g.id = any (p.claimed)
      and g.goal <= case g.metric
        when 'days' then p.checkin_days
        when 'streak' then p.streak_best
        when 'owned' then cardinality(p.owned)
        else coalesce((p.stats->>g.metric)::integer, 0)
      end
    returning p.* into me;
  if not found then raise exception 'Ese premio todavía no se puede cobrar'; end if;
  return me;
end $$;

create or replace function public.bombardo_checkin()
returns public.bombardo_profiles language plpgsql security definer set search_path = '' as $$
declare me public.bombardo_profiles;
begin
  update public.bombardo_profiles p
    set coins = p.coins + 25, checkin_days = p.checkin_days + 1, checkin_on = public.bombardo_today()
    where p.id = auth.uid() and p.checkin_on is distinct from public.bombardo_today()
    returning p.* into me;
  if not found then raise exception 'Ya recogiste las monedas de hoy'; end if;
  return me;
end $$;

-- ----- lo que se ve de los demás: nunca el correo, ni las monedas, ni la hora de sus partidas -----

-- Etiqueta corta para distinguir nombres repetidos: «Ana#3F9A»
create or replace function public.bombardo_tag(uid uuid) returns text language sql immutable set search_path = '' as $$
  select upper(left(uid::text, 4));
$$;

-- period: 'week' (desde el lunes) o 'all'. metric: 'wins', 'points', 'battles' o, solo en 'all', 'level'.
-- El uid solo sale si su perfil es público. Quien consulta siempre recibe también su propio puesto
drop function if exists public.bombardo_ranking(text, text);
create function public.bombardo_ranking(period text, metric text)
returns table (place bigint, uid uuid, username text, tag text, color smallint, main_color text, equipped jsonb, value bigint, me boolean)
language sql stable security definer set search_path = '' as $$
  with score as (
    select r.player, case metric when 'wins' then count(*) filter (where r.won) when 'points' then sum(r.points) else count(*) end as value
    from public.bombardo_results r
    where period = 'week' and r.mode <> 'coop'
      and r.played_at >= date_trunc('week', now() at time zone 'America/Bogota') at time zone 'America/Bogota'
    group by r.player
    union all
    select p.id, coalesce((p.stats->>(case when metric in ('wins', 'points', 'level') then metric else 'battles' end))::bigint, 0)
    from public.bombardo_profiles p where period <> 'week'
  ), ranked as (
    select rank() over (order by s.value desc) as place, s.player, s.value from score s where s.value > 0
  )
  select r.place, case when p.open or p.id = auth.uid() then p.id end, coalesce(p.username, 'Jugador'),
    public.bombardo_tag(p.id), p.color, p.main_color, p.equipped, r.value, coalesce(p.id = auth.uid(), false)
  from ranked r join public.bombardo_profiles p on p.id = r.player
  where r.place <= 100 or p.id = auth.uid()
  order by r.place, p.username limit 150;
$$;

-- La ficha de alguien. Sin filas si no existe o si la tiene cerrada
drop function if exists public.bombardo_player(uuid);
create function public.bombardo_player(uid uuid)
returns table (
  id uuid, username text, tag text, color smallint, main_color text, equipped jsonb, stats jsonb, bio text, since timestamptz,
  streak_best integer, owned integer, claimed integer, recent jsonb, open boolean, me boolean
)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.username, 'Jugador'), public.bombardo_tag(p.id), p.color, p.main_color, p.equipped, p.stats,
    nullif(trim(regexp_replace(p.bio, '[[:cntrl:]]+', ' ', 'g')), ''), p.created_at,
    p.streak_best, cardinality(p.owned), cardinality(p.claimed),
    (select jsonb_agg(jsonb_build_object('mode', r.mode, 'won', r.won, 'points', r.points, 'level', r.level) order by r.played_at desc)
      from (select * from public.bombardo_results x where x.player = p.id order by x.played_at desc limit 10) r),
    p.open, coalesce(p.id = auth.uid(), false)
  from public.bombardo_profiles p
  where p.id = bombardo_player.uid and (p.open or p.id = auth.uid());
$$;

-- Lo que el servidor de salas necesita para vestir a alguien
create or replace function public.bombardo_look(uid uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('open', p.open, 'equipped', p.equipped,
    'emotes', array(select split_part(x, ':', 2) from unnest(p.owned) x where x like 'emote:%'))
  from public.bombardo_profiles p where p.id = bombardo_look.uid;
$$;

revoke all on function public.bombardo_buy(text), public.bombardo_equip(text), public.bombardo_claim(text), public.bombardo_checkin(),
  public.bombardo_ranking(text, text), public.bombardo_player(uuid), public.bombardo_look(uuid) from public, anon;
grant execute on function public.bombardo_buy(text), public.bombardo_equip(text), public.bombardo_claim(text), public.bombardo_checkin() to authenticated;
grant execute on function public.bombardo_ranking(text, text), public.bombardo_player(uuid), public.bombardo_look(uuid) to anon, authenticated;
