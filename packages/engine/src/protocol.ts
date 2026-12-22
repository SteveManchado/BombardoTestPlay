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
  color: number;
  ready: boolean;
  online: boolean;
  team: Team;
}

export interface RoomView {
  code: string;
  phase: Phase;
  mode: Mode;
  /** Puesto del anfitrión. */
  host: number;
  /** Tu puesto. */
  you: number;
  max: number;
  settings: Settings;
  players: PlayerView[];
  result: (MatchResult & { scores: Record<number, number> }) | null;
}

export interface ChatMsg {
  id: number;
  /** 0: aviso de la sala. */
  slot: number;
  name: string;
  color: number;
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
  flames: [cell: number, end: number, shape: number][];
}

export type GameEvent =
  | { e: 'pick'; slot: number; item: ItemKind }
  | { e: 'die'; slot: number; by: number }
  | { e: 'map' };

export interface TickSnap {
  /** Tick; negativo durante la cuenta atrás. */
  n: number;
  /** Segundos que quedan. */
  left: number;
  f: FighterSnap[];
  ev?: GameEvent[];
  /** Solo viene cuando el mapa cambió. */
  field?: FieldSnap;
}

export type ClientMsg =
  | { t: 'hello'; name: string; color: number; mode: Mode }
  | { t: 'profile'; name: string; color: number }
  | { t: 'ready'; ready: boolean }
  | { t: 'settings'; settings: Partial<Settings> }
  | { t: 'mode'; mode: Mode }
  | { t: 'team'; team: Team }
  | { t: 'start' }
  | { t: 'again' }
  | { t: 'step'; e: number; d: Dir }
  | { t: 'bomb'; e: number; c: number }
  | { t: 'chat'; text: string }
  | { t: 'leave' };

export type ServerMsg =
  | { t: 'room'; room: RoomView }
  | { t: 'tick'; s: TickSnap }
  | { t: 'chat'; msgs: ChatMsg[] }
  /** No pudiste entrar: sala llena o partida en curso. */
  | { t: 'denied'; text: string }
  | { t: 'error'; text: string };
