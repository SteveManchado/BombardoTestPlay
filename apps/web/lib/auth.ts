'use client';

import { useSyncExternalStore } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { NAME_MAX, asColors, type Mode, type Outfit } from '@bb/engine';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { cleanStats, getSaved, onSaved, replaceSaved, resetSaved, toWallet, type Profile, type Saved } from './profile';

// Cuenta V3D1: el registro (Supabase Auth) es el mismo para todos los juegos y cada juego guarda su
// perfil en su propia tabla. La de aquí es `bombardo_profiles` (nombre, colores y marcador). Cada
// persona solo ve su fila y cambia su nombre y sus colores: el marcador lo escribe el servidor de las
// partidas (ver supabase/schema.sql).

export const authEnabled = !!(SUPABASE_URL && SUPABASE_KEY);

const TABLE = 'bombardo_profiles';
/** Marca en la cuenta desde qué juego se creó. */
const GAME = 'bombardo';

let client: Promise<SupabaseClient> | null = null;
/** La librería solo se descarga si hay cuentas activadas. */
function supa(): Promise<SupabaseClient> {
  return (client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: 'pkce', storageKey: 'bb_auth' } }),
  ));
}

interface AuthState {
  ready: boolean;
  user: User | null;
  /** La cuenta ya existía (de otro juego) y todavía no tiene perfil de Bombardo. */
  setup: boolean;
  /** No se pudo guardar o traer tu perfil. */
  error: string | null;
}
const START: AuthState = { ready: !authEnabled, user: null, setup: false, error: null };
let state = START;
const listeners = new Set<() => void>();
const set = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  listeners.forEach((f) => f());
};

// ----- guardar el perfil en la nube -----

/** Usuario cuyo perfil ya se trajo. Hasta entonces no se sube nada: taparía lo guardado. */
let synced: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

async function push() {
  clearTimeout(timer);
  timer = undefined;
  if (!synced) return;
  const { name, color, second } = getSaved();
  const row = { id: synced, username: name.trim().slice(0, NAME_MAX) || null, main_color: color, second_color: second, updated_at: new Date().toISOString() };
  const { error } = await (await supa()).from(TABLE).upsert(row);
  set({ error: error?.message ?? null });
}

/**
 * El perfil al entrar con una cuenta. El nombre y los colores pueden venir de este navegador; el
 * marcador siempre es el de la cuenta, porque lo de un invitado cualquiera podría inventarlo.
 */
interface Row extends Record<string, unknown> {
  username: string | null;
  /** Puesto en la paleta: lo que se guardaba antes de poder elegir cualquier color. */
  color?: number;
  main_color?: string | null;
  second_color?: string | null;
  stats: unknown;
}

export function mergeSaved(local: Saved, remote: Row | null, user: string): Saved {
  const stranger = local.account !== null && local.account !== user;
  return {
    name: remote?.username ?? (stranger ? '' : local.name),
    ...(remote ? asColors(remote.main_color ?? remote.color, remote.second_color) : stranger ? asColors(null, null) : { color: local.color, second: local.second }),
    stats: cleanStats(remote?.stats),
    account: user,
    wallet: toWallet(remote),
  };
}

/** El servidor guardó una partida: se trae el marcador nuevo. */
export async function refreshStats() {
  if (!synced) return;
  const user = synced;
  const { data } = await (await supa()).from(TABLE).select('*').eq('id', user).maybeSingle();
  if (data && synced === user) replaceSaved({ ...getSaved(), stats: cleanStats(data.stats), wallet: toWallet(data) });
}

/** Comprar, ponerse algo o cobrar: lo decide Supabase y devuelve la cuenta al día. Da el error en palabras, o null. */
async function act(fn: string, args?: Record<string, string>): Promise<string | null> {
  if (!synced) return 'Entra con tu cuenta V3D1';
  const user = synced;
  try {
    const { data, error } = await (await supa()).rpc(fn, args);
    if (error) return error.code === 'P0001' ? error.message : 'No se pudo completar, inténtalo de nuevo';
    if (synced === user) replaceSaved({ ...getSaved(), wallet: toWallet(data as Record<string, unknown>) });
    return null;
  } catch {
    return 'No hay conexión con las cuentas, inténtalo de nuevo';
  }
}
export const buy = (item: string) => act('bombardo_buy', { item });
export const equip = (item: string) => act('bombardo_equip', { item });
export const claim = (goal: string) => act('bombardo_claim', { goal_id: goal });
export const checkIn = () => act('bombardo_checkin');

/** Tu presentación y si los demás pueden ver tu perfil. */
export async function saveCard(patch: { bio?: string; open?: boolean }): Promise<string | null> {
  const { wallet } = getSaved();
  if (!synced || !wallet) return 'Entra con tu cuenta V3D1';
  const row = { ...patch, ...(patch.bio !== undefined && { bio: patch.bio.trim() || null }) };
  const { error } = await (await supa()).from(TABLE).update(row).eq('id', synced);
  if (error) return 'No se pudo guardar, inténtalo de nuevo';
  replaceSaved({ ...getSaved(), wallet: { ...wallet, ...patch } });
  return null;
}

// ----- lo que se ve de los demás -----

export interface RankRow {
  place: number;
  uid: string | null;
  username: string;
  tag: string;
  color: string;
  equipped: Outfit;
  value: number;
  me: boolean;
}
export interface PlayerRow {
  id: string;
  username: string;
  tag: string;
  color: string;
  equipped: Outfit;
  stats: unknown;
  bio: string | null;
  since: string;
  streak_best: number;
  owned: number;
  claimed: number;
  recent: { mode: Mode; won: boolean; points: number; level: number }[] | null;
  open: boolean;
  me: boolean;
}

export async function fetchRanking(period: 'week' | 'all', metric: string): Promise<RankRow[]> {
  const { data, error } = await (await supa()).rpc('bombardo_ranking', { period, metric });
  if (error) throw error;
  return data.map((r: RankRow & Pick<Row, 'main_color'>) => ({ ...r, color: asColors(r.main_color ?? r.color, null).color }));
}

/** La ficha de alguien (null: no existe o la tiene cerrada). */
export async function fetchPlayer(uid: string): Promise<PlayerRow | null> {
  const { data, error } = await (await supa()).rpc('bombardo_player', { uid });
  if (error) throw error;
  const row = data[0] as (PlayerRow & Pick<Row, 'main_color'>) | undefined;
  return row ? { ...row, color: asColors(row.main_color ?? row.color, null).color } : null;
}

/** La sesión, para que el servidor de salas compruebe quién eres (null: invitado). */
export async function accessToken(): Promise<string | null> {
  if (!authEnabled) return null;
  try {
    return (await (await supa()).auth.getSession()).data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function pull(user: User) {
  const { data, error } = await (await supa()).from(TABLE).select('*').eq('id', user.id).maybeSingle();
  if (state.user?.id !== user.id) return;
  if (error) return set({ error: error.message });
  const local = getSaved();
  const merged = mergeSaved(local, data, user.id);
  merged.name ||= accountName(user);
  if (!data && local.account !== user.id && !(user.user_metadata?.game === GAME && merged.name)) {
    // Lo jugado como invitado espera aquí hasta que termine su perfil
    if (local.account) resetSaved();
    return set({ setup: true });
  }
  synced = user.id;
  replaceSaved(merged);
  await push();
  // recién creada, la fila ya tiene sus monedas
  if (!data) await refreshStats();
}

/** El nombre con el que se registró en V3D1, para proponerlo. */
export const accountName = (user: User) =>
  String(user.user_metadata?.name ?? '')
    .trim()
    .slice(0, NAME_MAX);

/** Crea el perfil de Bombardo de una cuenta que venía de otro juego. */
export async function finishSetup(profile: Partial<Profile>) {
  const { user } = state;
  if (!user || !state.setup) return;
  synced = user.id;
  replaceSaved({ ...mergeSaved(getSaved(), null, user.id), ...profile });
  set({ setup: false });
  await push();
  await refreshStats();
}

let started = false;
export function startAuth() {
  if (started || !authEnabled) return;
  started = true;
  onSaved(() => {
    if (!synced) return;
    clearTimeout(timer);
    timer = setTimeout(push, 1000);
  });
  // Si cierras la página justo después de una partida, se guarda antes de salir
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer) void push();
  });
  supa().then(
    (sb) =>
      sb.auth.onAuthStateChange((_event, session) => {
        const user = session?.user ?? null;
        const changed = user?.id !== state.user?.id;
        set({ user, ready: true, setup: !changed && state.setup });
        // fuera de este aviso: Supabase no deja hacer consultas mientras lo entrega
        if (user && changed) setTimeout(() => void pull(user), 0);
        if (!user) {
          synced = null;
          if (getSaved().account) resetSaved();
        }
      }),
    () => set({ ready: true, error: 'No se pudo conectar con las cuentas' }),
  );
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => state,
    () => START,
  );
}

// ----- acciones: devuelven el error en palabras, o null si salió bien -----

const back = (query = '') => `${location.origin}/cuenta${query}`;

const HAS_ACCOUNT = 'Ese correo ya tiene cuenta V3D1: inicia sesión con la misma contraseña que usas en ParesPeste o en Bombardo';

function explain(e: { message: string } | null): string | null {
  if (!e) return null;
  const m = e.message;
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos';
  if (/email not confirmed/i.test(m)) return 'Confirma tu correo antes de entrar: revisa tu bandeja de entrada';
  if (/already (been )?registered|already exists/i.test(m)) return HAS_ACCOUNT;
  if (/different from the old/i.test(m)) return 'Esa ya es tu contraseña, elige otra';
  if (/password/i.test(m)) return 'Elige una contraseña más larga o más difícil de adivinar';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Demasiados intentos, espera un momento';
  if (/fetch|network/i.test(m)) return 'No hay conexión con las cuentas, inténtalo de nuevo';
  return m;
}

export async function signUp(email: string, password: string) {
  const { name } = getSaved();
  const { data, error } = await (
    await supa()
  ).auth.signUp({ email, password, options: { emailRedirectTo: back(), data: { name, game: GAME } } });
  // Con la confirmación por correo activada, Supabase no da error si ya existía: devuelve una cuenta sin identidades
  if (!error && data.user?.identities?.length === 0) return { error: HAS_ACCOUNT, confirm: false };
  return { error: explain(error), confirm: !error && !data.session };
}

export async function signIn(email: string, password: string) {
  return explain((await (await supa()).auth.signInWithPassword({ email, password })).error);
}

export async function signInWithGoogle() {
  return explain((await (await supa()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back() } })).error);
}

export async function sendReset(email: string) {
  return explain((await (await supa()).auth.resetPasswordForEmail(email, { redirectTo: back('?reset=1') })).error);
}

export async function updatePassword(password: string) {
  return explain((await (await supa()).auth.updateUser({ password })).error);
}

/** Cierra la sesión solo en este dispositivo. Tu marcador queda en la cuenta y aquí empieza un invitado nuevo. */
export async function signOut() {
  if (timer) await push();
  synced = null;
  await (await supa()).auth.signOut({ scope: 'local' });
  if (getSaved().account) resetSaved();
}

/** ¿Está activado «Continuar con Google» en Supabase? */
export async function googleEnabled(): Promise<boolean> {
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    return !!(await r.json())?.external?.google;
  } catch {
    return false;
  }
}
