import { BRICK_DENSITY, COLS_MAX } from './constants';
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

/**
 * Una casilla se identifica con un solo número. Las filas miden siempre COLS_MAX, también en los
 * mapas pequeños (lo que sobra es muro): así el número vale igual en todos los modos.
 */
export const cellAt = (c: number, r: number) => r * COLS_MAX + c;
export const colOf = (cell: number) => cell % COLS_MAX;
export const rowOf = (cell: number) => Math.floor(cell / COLS_MAX);

/** La casilla vecina (el borde del mapa siempre es muro, así que nunca se sale). */
export function neighbour(cell: number, dir: Dir): number {
  const [dc, dr] = DELTA[dir];
  return cell + dr * COLS_MAX + dc;
}

export interface Field {
  grid: Cell[];
  /** Objetos escondidos bajo los ladrillos: solo los conoce el servidor. */
  hidden: Map<number, ItemKind>;
}

export interface FieldOptions {
  cols: number;
  rows: number;
  /** Probabilidad de que un ladrillo esconda un objeto (0 a 1). */
  density: number;
  items: readonly ItemKind[];
  /** Casillas de salida: ellas y sus alrededores quedan sin ladrillos. */
  spawns: readonly number[];
}

export function isWall(c: number, r: number, cols: number, rows: number) {
  return r === 0 || c === 0 || r >= rows - 1 || c >= cols - 1 || (r % 2 === 0 && c % 2 === 0);
}

/** Las casillas de juego en espiral, del borde al centro: así se cierra el mapa en la muerte súbita. */
export function spiral(cols: number, rows: number): number[] {
  const out: number[] = [];
  for (let k = 1; k <= Math.min(cols, rows) / 2; k++) {
    const [left, top, right, bottom] = [k, k, cols - 1 - k, rows - 1 - k];
    if (left > right || top > bottom) break;
    for (let c = left; c <= right; c++) out.push(cellAt(c, top));
    for (let r = top + 1; r <= bottom; r++) out.push(cellAt(right, r));
    if (bottom > top) for (let c = right - 1; c >= left; c--) out.push(cellAt(c, bottom));
    if (right > left) for (let r = bottom - 1; r > top; r--) out.push(cellAt(left, r));
  }
  return out.filter((cell) => !isWall(colOf(cell), rowOf(cell), cols, rows));
}

export function generateField(rng: Rng, { cols, rows, density, items, spawns }: FieldOptions): Field {
  const grid: Cell[] = [];
  const hidden = new Map<number, ItemKind>();
  const free = (c: number, r: number) =>
    spawns.some((s) => Math.abs(colOf(s) - c) + Math.abs(rowOf(s) - r) <= 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS_MAX; c++) {
      if (isWall(c, r, cols, rows)) grid.push(Cell.Wall);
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
