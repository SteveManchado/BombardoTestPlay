import type { Brain } from './bots';
import type { EnemyKind, Mode } from './protocol';

/** Medidas y tiempos del juego. Los tiempos van en «ticks» del motor (30 por segundo). */
export const TICK_RATE = 30;
export const TICK_MS = 1000 / TICK_RATE;

export const TILE = 32;
/** Medidas del mapa más grande. Los demás usan su esquina superior izquierda (ver cellAt). */
export const COLS_MAX = 19;
export const ROWS_MAX = 13;

export const COUNTDOWN_TICKS = 3 * TICK_RATE;
export const FUSE_TICKS = 3 * TICK_RATE;
export const FLAME_TICKS = TICK_RATE / 2;
export const RESPAWN_TICKS = 1.5 * TICK_RATE;
/** Al reaparecer nadie te puede quemar durante este rato. */
export const SHIELD_TICKS = 1.5 * TICK_RATE;

/** Campaña: vidas de cada jugador y enemigos de cada nivel (del 5 en adelante solo se aceleran). */
export const LIVES = 3;
export const enemiesAt = (level: number) => Math.min(6, 1 + level);
/** Muerte súbita: respiro inicial y ticks entre un muro y el siguiente. */
export const SUDDEN_DELAY = 3 * TICK_RATE;
export const FALL_TICKS = 6;
/** Mejoras con las que todos empiezan la muerte súbita. */
export const SUDDEN_KIT = { range: 3, maxBombs: 2 };
/** Si los demás se van antes de esto, la partida no cuenta para el marcador. */
export const MIN_MATCH_TICKS = 30 * TICK_RATE;
/** Lo que se espera la revancha antes de volver todos a la sala. */
export const OVER_SECONDS = 25;
/** Con todos listos, lo que se espera a un anfitrión que no responde. */
export const HOST_IDLE_SECONDS = 40;
export const WATCHERS_MAX = 8;
export const BRICK_DENSITY = 0.6;

/** Velocidad en píxeles por tick (una casilla mide 32). */
export const SPEED_BASE = 4;
export const SPEED_STEP = 1;
export const SPEED_MAX = 8;
export const BOT_SPEED = 2.6;

/** Lo que distingue a cada enemigo de la campaña. */
export const ENEMIES: Record<EnemyKind, { speed: number; range: number; bombs: number; brain: Brain }> = {
  mine: { speed: 2.6, range: 2, bombs: 1, brain: 'patrol' },
  tank: { speed: 1.9, range: 3, bombs: 1, brain: 'digger' },
  robot: { speed: 2.3, range: 2, bombs: 2, brain: 'hunter' },
  wheel: { speed: 3.4, range: 1, bombs: 1, brain: 'chaser' },
};

export const RANGE_BASE = 2;
export const BOMBS_BASE = 1;

/** Órdenes que un jugador puede tener esperando en el servidor. */
export const QUEUE_MAX = 6;

export interface ModeRules {
  max: number;
  cols: number;
  rows: number;
  /** Puntos con los que se gana (por equipo en `teams`); 0: no se gana por puntos. */
  goal: number;
  seconds: number;
}
export const MODES: Record<Mode, ModeRules> = {
  pvp: { max: 4, cols: 15, rows: 11, goal: 3, seconds: 120 },
  war: { max: 8, cols: 19, rows: 13, goal: 5, seconds: 180 },
  teams: { max: 8, cols: 19, rows: 13, goal: 10, seconds: 180 },
  coop: { max: 2, cols: 15, rows: 11, goal: 0, seconds: 120 },
};
export const TEAM_MAX = 4;
export const NAME_MAX = 10;
export const CHAT_MAX = 80;
