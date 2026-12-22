import { useSyncExternalStore } from 'react';
import { asColors, getItem, type Colors, type Item, type Metric, type Outfit } from '@bb/engine';

export interface Profile extends Colors {
  name: string;
}

export const STATS = ['battles', 'wins', 'points', 'campaigns', 'cleared', 'level'] as const;
/** Partidas jugadas y ganadas, puntos conseguidos, campañas jugadas y superadas, y nivel más alto. */
export type Stats = Record<(typeof STATS)[number], number>;

/** Lo de la cuenta: monedas, cosméticos y retos. Solo lo cambia Supabase; aquí hay una copia para mostrarlo. */
export interface Wallet {
  coins: number;
  owned: string[];
  equipped: Outfit;
  claimed: string[];
  bio: string;
  open: boolean;
  checkinOn: string | null;
  checkinDays: number;
  streak: number;
  streakBest: number;
  streakOn: string | null;
}

/** Todo lo que se recuerda de ti en este navegador. */
export interface Saved extends Profile {
  stats: Stats;
  /** Cuenta a la que pertenece (null: invitado). */
  account: string | null;
  /** null: invitado. */
  wallet: Wallet | null;
}

const KEY = 'bb_profile_v1';
const SECRET = 'bb_secret_v1';

export function cleanStats(raw: unknown): Stats {
  const s = (raw ?? {}) as Partial<Stats>;
  return Object.fromEntries(STATS.map((k) => [k, Number.isSafeInteger(s[k]) && s[k]! > 0 ? s[k]! : 0])) as Stats;
}

const GUEST: Saved = { name: '', ...asColors(null, null), stats: cleanStats(null), account: null, wallet: null };
let saved: Saved | null = null;
const views = new Set<() => void>();
const savers = new Set<(p: Saved) => void>();

export function getSaved(): Saved {
  if (saved || typeof window === 'undefined') return saved ?? GUEST;
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    saved = {
      name: typeof p.name === 'string' ? p.name : '',
      ...asColors(p.color, p.second),
      stats: cleanStats(p.stats),
      account: typeof p.account === 'string' ? p.account : null,
      // se vuelve a traer al entrar: mientras, no se enseña nada viejo
      wallet: null,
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
export function loadProfile(): Profile {
  const { name, color, second } = getSaved();
  return { name, color, second };
}
export const saveProfile = (p: Partial<Profile>) => save(p);

/** Suma una partida de invitado. Con cuenta, el marcador lo lleva el servidor. */
export function addStats({ level = 0, ...gained }: Partial<Stats>) {
  const { stats, account } = getSaved();
  if (account) return;
  const next = Object.fromEntries(STATS.map((k) => [k, stats[k] + ((gained as Partial<Stats>)[k] ?? 0)])) as Stats;
  save({ stats: { ...next, level: Math.max(stats.level, level) } });
}

/** El día de los registros y las rachas, igual que en Supabase. */
export const today = (daysAgo = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(Date.now() - daysAgo * 86_400_000);

export const owns = (w: Wallet | null, item: Item) => item.price === 0 || !!w?.owned.includes(item.id);

/** Cuánto llevas en cada cosa que piden los retos. */
export function progressOf({ stats, wallet }: Saved, metric: Metric): number {
  if (metric === 'days') return wallet?.checkinDays ?? 0;
  if (metric === 'streak') return wallet?.streakBest ?? 0;
  if (metric === 'owned') return wallet?.owned.length ?? 0;
  return stats[metric];
}

/** La fila de la cuenta, tal como la entrega Supabase. */
export function toWallet(row: Record<string, unknown> | null | undefined): Wallet | null {
  if (typeof row?.coins !== 'number') return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  const day = (v: unknown) => (typeof v === 'string' ? v : null);
  return {
    coins: row.coins,
    owned: list(row.owned).filter((id) => getItem(id)),
    equipped: (row.equipped ?? {}) as Outfit,
    claimed: list(row.claimed),
    bio: typeof row.bio === 'string' ? row.bio : '',
    open: row.open !== false,
    checkinOn: day(row.checkin_on),
    checkinDays: num(row.checkin_days),
    streak: num(row.streak),
    streakBest: num(row.streak_best),
    streakOn: day(row.streak_on),
  };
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
