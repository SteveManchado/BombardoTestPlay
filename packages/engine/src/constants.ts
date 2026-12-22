import type { EnemyKind } from './protocol';

/** Medidas y tiempos del juego. Los tiempos van en «ticks» del motor (30 por segundo). */
export const TICK_RATE = 30;
export const TICK_MS = 1000 / TICK_RATE;

export const TILE = 32;
export const COLS = 15;
export const ROWS = 11;

export const COUNTDOWN_TICKS = 3 * TICK_RATE;
export const ROUND_TICKS = 120 * TICK_RATE;
export const FUSE_TICKS = 3 * TICK_RATE;
export const FLAME_TICKS = TICK_RATE / 2;
export const RESPAWN_TICKS = 1.5 * TICK_RATE;
/** Al reaparecer nadie te puede quemar durante este rato. */
export const SHIELD_TICKS = 1.5 * TICK_RATE;

export const WIN_SCORE = 3;
export const COOP_BOTS = 3;
export const BRICK_DENSITY = 0.6;

/** Velocidad en píxeles por tick (una casilla mide 32). */
export const SPEED_BASE = 4;
export const SPEED_STEP = 1;
export const SPEED_MAX = 8;
export const BOT_SPEED = 2.6;

/** Lo que distingue a cada enemigo de la campaña. */
export const ENEMIES: Record<EnemyKind, { speed: number; range: number; bombs: number }> = {
  mine: { speed: 2.6, range: 2, bombs: 1 },
  tank: { speed: 1.9, range: 3, bombs: 1 },
  robot: { speed: 2.3, range: 2, bombs: 2 },
  wheel: { speed: 3.4, range: 1, bombs: 1 },
};

export const RANGE_BASE = 2;
export const BOMBS_BASE = 1;

/** Órdenes que un jugador puede tener esperando en el servidor. */
export const QUEUE_MAX = 6;

export const MAX_PLAYERS = { pvp: 4, coop: 2 } as const;
export const NAME_MAX = 10;
export const CHAT_MAX = 80;
export const COLOR_COUNT = 6;
