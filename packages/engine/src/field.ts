import { BRICK_DENSITY, COLS, ROWS } from './constants';
import { pick, type Rng } from './rng';

export const Cell = { Empty: 0, Wall: 1, Brick: 2 } as const;
export type Cell = (typeof Cell)[keyof typeof Cell];

export type ItemKind = 'fire' | 'bomb' | 'speed';
export const ITEM_KINDS: readonly ItemKind[] = ['fire', 'bomb', 'speed'];

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
export const DELTA: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

/** Una casilla se identifica con un solo número: fila * columnas + columna. */
export const cellAt = (c: number, r: number) => r * COLS + c;
export const colOf = (cell: number) => cell % COLS;
export const rowOf = (cell: number) => Math.floor(cell / COLS);

/** La casilla vecina (el borde del mapa siempre es muro, así que nunca se sale). */
export function neighbour(cell: number, dir: Dir): number {
  const [dc, dr] = DELTA[dir];
  return cell + dr * COLS + dc;
}

export interface Field {
  grid: Cell[];
  /** Objetos escondidos bajo los ladrillos: solo los conoce el servidor. */
  hidden: Map<number, ItemKind>;
}

export interface FieldOptions {
  /** Probabilidad de que un ladrillo esconda un objeto (0 a 1). */
  density: number;
  items: readonly ItemKind[];
  /** Casillas de salida: ellas y sus alrededores quedan sin ladrillos. */
  spawns: readonly number[];
}

export function isWall(c: number, r: number) {
  return r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1 || (r % 2 === 0 && c % 2 === 0);
}

export function generateField(rng: Rng, { density, items, spawns }: FieldOptions): Field {
  const grid: Cell[] = [];
  const hidden = new Map<number, ItemKind>();
  const free = (c: number, r: number) =>
    spawns.some((s) => Math.abs(colOf(s) - c) + Math.abs(rowOf(s) - r) <= 2);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (isWall(c, r)) grid.push(Cell.Wall);
      else if (free(c, r) || rng() >= BRICK_DENSITY) grid.push(Cell.Empty);
      else {
        grid.push(Cell.Brick);
        if (items.length && rng() < density) hidden.set(cellAt(c, r), pick(rng, items));
      }
    }
  }
  return { grid, hidden };
}

export interface FlameCell {
  cell: number;
  /** 0: centro. 1 a 4: brazo hacia DIRS[shape - 1]. 5 a 8: punta hacia DIRS[shape - 5]. */
  shape: number;
}

/**
 * Lo que alcanza una explosión. Los muros la frenan; el primer ladrillo de cada brazo se
 * rompe y ahí se detiene.
 */
export function flameCells(grid: readonly Cell[], origin: number, range: number): FlameCell[] {
  const out: FlameCell[] = [{ cell: origin, shape: 0 }];
  DIRS.forEach((dir, d) => {
    const before = out.length;
    let cell = origin;
    for (let i = 0; i < range; i++) {
      cell = neighbour(cell, dir);
      if (grid[cell] === Cell.Wall) break;
      out.push({ cell, shape: d + 1 });
      if (grid[cell] === Cell.Brick) break;
    }
    if (out.length > before) out[out.length - 1].shape = d + 5;
  });
  return out;
}

/** Solo las casillas, para quien no necesita dibujarla. */
export const blast = (grid: readonly Cell[], origin: number, range: number) => flameCells(grid, origin, range).map((f) => f.cell);
