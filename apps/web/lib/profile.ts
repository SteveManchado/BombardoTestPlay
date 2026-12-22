import { useSyncExternalStore } from 'react';

export interface Profile {
  name: string;
  color: number;
}

export const STATS = ['battles', 'wins', 'points', 'campaigns', 'cleared', 'level'] as const;
/** Partidas jugadas y ganadas, puntos conseguidos, campañas jugadas y superadas, y nivel más alto. */
export type Stats = Record<(typeof STATS)[number], number>;

/** Todo lo que se recuerda de ti en este navegador. */
export interface Saved extends Profile {
  stats: Stats;
  /** Cuenta a la que pertenece (null: invitado). */
  account: string | null;
}

const KEY = 'bb_profile_v1';
const SECRET = 'bb_secret_v1';

export function cleanStats(raw: unknown): Stats {
  const s = (raw ?? {}) as Partial<Stats>;
  return Object.fromEntries(STATS.map((k) => [k, Number.isSafeInteger(s[k]) && s[k]! > 0 ? s[k]! : 0])) as Stats;
}

const GUEST: Saved = { name: '', color: 0, stats: cleanStats(null), account: null };
let saved: Saved | null = null;
const views = new Set<() => void>();
const savers = new Set<(p: Saved) => void>();

export function getSaved(): Saved {
  if (saved || typeof window === 'undefined') return saved ?? GUEST;
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    saved = {
      name: typeof p.name === 'string' ? p.name : '',
      color: Number.isInteger(p.color) ? p.color! : 0,
      stats: cleanStats(p.stats),
      account: typeof p.account === 'string' ? p.account : null,
    };
  } catch {
    saved = GUEST;
  }
  return saved;
}

/** Cambia el perfil sin avisar a la nube: es lo que usa la cuenta al traer lo guardado. */
export function replaceSaved(p: Saved) {
  saved = p;
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* navegación privada: se juega igual, solo que no se recuerda */
  }
  views.forEach((f) => f());
}

function save(patch: Partial<Saved>) {
  replaceSaved({ ...getSaved(), ...patch });
  savers.forEach((f) => f(getSaved()));
}

export const resetSaved = () => replaceSaved(GUEST);
export const onSaved = (f: (p: Saved) => void) => void savers.add(f);
export const loadProfile = (): Profile => ({ name: getSaved().name, color: getSaved().color });
export const saveProfile = ({ name, color }: Profile) => save({ name, color });

/** Suma una partida de invitado. Con cuenta, el marcador lo lleva el servidor. */
export function addStats({ level = 0, ...gained }: Partial<Stats>) {
  const { stats, account } = getSaved();
  if (account) return;
  const next = Object.fromEntries(STATS.map((k) => [k, stats[k] + ((gained as Partial<Stats>)[k] ?? 0)])) as Stats;
  save({ stats: { ...next, level: Math.max(stats.level, level) } });
}

export function useSaved(): Saved {
  return useSyncExternalStore(
    (f) => {
      views.add(f);
      return () => views.delete(f);
    },
    getSaved,
    () => GUEST,
  );
}

/** Tu llave en las salas. Es de esta pestaña: así puedes recargar sin perder el puesto, o jugar con dos pestañas. */
export function sessionSecret(): string {
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const old = sessionStorage.getItem(SECRET);
    if (old) return old;
    const s = fresh();
    sessionStorage.setItem(SECRET, s);
    return s;
  } catch {
    return fresh();
  }
}
