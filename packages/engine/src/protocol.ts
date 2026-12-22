import type { Look } from './cosmetics';
import type { Dir, ItemKind } from './field';
import type { MatchResult } from './match';

/** Batalla, guerra (todos contra todos), guerra por equipos y campaña. */
export type Mode = 'pvp' | 'war' | 'teams' | 'coop';
/** 1: rojo. 2: azul. 0: sin equipos. */
export type Team = 0 | 1 | 2;
export const THEMES = ['grass', 'wood', 'desert', 'snow'] as const;
export type Theme = (typeof THEMES)[number];
/** Enemigos de la campaña. */
export type EnemyKind = 'mine' | 'tank' | 'robot' | 'wheel';
export type Phase = 'lobby' | 'playing' | 'over';

export interface Settings {
  theme: Theme | 'random';
  density: number;
  items: ItemKind[];
}

export interface PlayerView {
  slot: number;
  name: string;
  /** El que lleva en esta sala (#rrggbb): su favorito, si nadie tiene uno parecido. */
  color: string;
  ready: boolean;
  online: boolean;
  team: Team;
  bot: boolean;
  /** Sus cosméticos (sin cuenta, los de siempre). */
  look: Look;
  /** Su cuenta, solo si tiene el perfil público: sirve para abrir su ficha. */
  uid?: string;
}

export interface RoomView {
  code: string;
  phase: Phase;
  mode: Mode;
  /** Puesto del anfitrión. */
  host: number;
  /** Tu puesto (0: miras, y entras en cuanto haya sitio). */
  you: number;
  max: number;
  settings: Settings;
  players: PlayerView[];
  /** Cuántas personas miran o esperan puesto. */
  watching: number;
  /** Nivel de la campaña. */
  level: number;
  /** `counts`: si la partida suma al marcador (contra puros bots, no). */
  result: (MatchResult & { scores: Record<number, number>; counts: boolean }) | null;
}

export interface ChatMsg {
  id: number;
  /** 0: aviso de la sala. */
  slot: number;
  name: string;
  color: string;
  text: string;
}

/** Un luchador en un tick. Nombres cortos porque viaja 30 veces por segundo. */
export interface FighterSnap {
  /** puesto */
  i: number;
  x: number;
  y: number;
  d: Dir;
  /** se está moviendo */
  m: 0 | 1;
  /** vivo */
  a: 0 | 1;
  /** protegido (acaba de reaparecer) */
  h: 0 | 1;
  /** puntos */
  k: number;
  s: number;
  /** alcance */
  r: number;
  /** bombas */
  b: number;
  /** época (ver Fighter.epoch) */
  e: number;
  /** qué enemigo es (solo en la campaña) */
  t?: EnemyKind;
  /** vidas (solo en la campaña) */
  v?: number;
}

export interface FieldSnap {
  theme: Theme;
  cols: number;
  rows: number;
  /** Una cifra por casilla: 0 vacío, 1 muro, 2 ladrillo */
  grid: string;
  items: [cell: number, kind: ItemKind][];
  bombs: [cell: number, owner: number, at: number][];
  /** `shape`: qué trozo de la explosión es (ver FlameCell) */
  flames: [cell: number, end: number, shape: number, owner: number][];
  /** Muerte súbita: las próximas casillas donde cae un muro. */
  warn?: number[];
}

export type GameEvent =
  | { e: 'pick'; slot: number; item: ItemKind }
  | { e: 'die'; slot: number; by: number }
  | { e: 'map' }
  | { e: 'sudden' };

export interface TickSnap {
  /** Tick; negativo durante la cuenta atrás. */
  n: number;
  /** Segundos que quedan. */
  left: number;
  f: FighterSnap[];
  /** Muerte súbita. */
  sd?: 1;
  /** Puntos de cada equipo: rojo y azul. */
  pts?: [number, number];
  ev?: GameEvent[];
  /** Solo viene cuando el mapa cambió. */
  field?: FieldSnap;
}

export type ClientMsg =
  /** `create`: abre la sala si no hay nadie. Sin él, un código mal escrito no crea nada. */
  | { t: 'hello'; name: string; color: string; second: string; mode: Mode; create?: boolean }
  /** La sesión V3D1, para que el servidor guarde tus resultados. */
  | { t: 'account'; token: string }
  | { t: 'profile'; name: string; color: string; second: string }
  | { t: 'ready'; ready: boolean }
  | { t: 'settings'; settings: Partial<Settings> }
  | { t: 'mode'; mode: Mode }
  | { t: 'team'; team: Team }
  | { t: 'bot' }
  | { t: 'kick'; slot: number }
  | { t: 'start' }
  | { t: 'again' }
  | { t: 'step'; e: number; d: Dir }
  | { t: 'bomb'; e: number; c: number }
  | { t: 'chat'; text: string }
  /** Reacción: la clave de un objeto `emote`. */
  | { t: 'emote'; key: string }
  | { t: 'leave' };

export type ServerMsg =
  | { t: 'room'; room: RoomView }
  | { t: 'tick'; s: TickSnap }
  | { t: 'chat'; msgs: ChatMsg[] }
  | { t: 'emote'; slot: number; key: string }
  /** No pudiste entrar, o te sacaron. `empty`: no hay nadie en esa sala. */
  | { t: 'denied'; text: string; empty?: boolean }
  /** Tu resultado ya está en tu cuenta. */
  | { t: 'saved' }
  | { t: 'error'; text: string };
