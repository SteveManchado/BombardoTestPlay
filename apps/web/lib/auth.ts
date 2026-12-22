'use client';

import { useSyncExternalStore } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { COLOR_COUNT, NAME_MAX } from '@bb/engine';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { STATS, cleanStats, getSaved, onSaved, replaceSaved, resetSaved, type Saved, type Stats } from './profile';

// Cuentas con Supabase. Lo que se guarda (nombre, color y marcador) vive en la tabla `profiles`,
// y las reglas de supabase/schema.sql hacen que cada persona solo pueda ver y tocar su fila.

export const authEnabled = !!(SUPABASE_URL && SUPABASE_KEY);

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
  /** No se pudo guardar o traer tu perfil. */
  error: string | null;
}
const START: AuthState = { ready: !authEnabled, user: null, error: null };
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
  const { name, color, stats } = getSaved();
  const row = { id: synced, username: name.trim().slice(0, NAME_MAX) || null, color, stats, updated_at: new Date().toISOString() };
  const { error } = await (await supa()).from('profiles').upsert(row);
  set({ error: error?.message ?? null });
}

/**
 * Une lo de este navegador con lo de la cuenta. Lo jugado como invitado se suma una sola vez;
 * si ya era de esta cuenta, vale el número más alto (los marcadores nunca bajan).
 */
export function mergeSaved(local: Saved, remote: { username: string | null; color: number; stats: unknown } | null, user: string): Saved {
  const theirs = cleanStats(remote?.stats);
  const join = (k: keyof Stats) =>
    local.account === null ? theirs[k] + local.stats[k] : local.account === user ? Math.max(theirs[k], local.stats[k]) : theirs[k];
  const stranger = local.account !== null && local.account !== user;
  return {
    name: remote?.username ?? (stranger ? '' : local.name),
    color: remote && remote.color >= 0 && remote.color < COLOR_COUNT ? remote.color : stranger ? 0 : local.color,
    stats: Object.fromEntries(STATS.map((k) => [k, join(k)])) as Stats,
    account: user,
  };
}

async function pull(user: User) {
  const { data, error } = await (await supa()).from('profiles').select('username,color,stats').eq('id', user.id).maybeSingle();
  if (state.user?.id !== user.id) return;
  if (error) return set({ error: error.message });
  const merged = mergeSaved(getSaved(), data, user.id);
  if (!data && !merged.name) merged.name = String(user.user_metadata?.name ?? '').slice(0, NAME_MAX);
  synced = user.id;
  replaceSaved(merged);
  await push();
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
        set({ user, ready: true });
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

function explain(e: { message: string } | null): string | null {
  if (!e) return null;
  const m = e.message;
  if (/invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos';
  if (/email not confirmed/i.test(m)) return 'Confirma tu correo antes de entrar: revisa tu bandeja de entrada';
  if (/already (been )?registered|already exists/i.test(m)) return 'Ese correo ya tiene cuenta, prueba a iniciar sesión';
  if (/different from the old/i.test(m)) return 'Esa ya es tu contraseña, elige otra';
  if (/password/i.test(m)) return 'Elige una contraseña más larga o más difícil de adivinar';
  if (/rate limit|too many|security purposes/i.test(m)) return 'Demasiados intentos, espera un momento';
  if (/fetch|network/i.test(m)) return 'No hay conexión con las cuentas, inténtalo de nuevo';
  return m;
}

export async function signUp(email: string, password: string) {
  const { name } = getSaved();
  const { data, error } = await (await supa()).auth.signUp({ email, password, options: { emailRedirectTo: back(), data: { name } } });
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
  resetSaved();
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
