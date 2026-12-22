import { TILE } from './constants';
import { Cell, DIRS, blast, neighbour, type Dir } from './field';
import type { Bomb, Fighter, Match } from './match';
import { pick } from './rng';

/**
 * Cómo juega cada bot. `hunter` lo ve todo y casi nunca cae. Los demás tienen una rutina que se puede aprender:
 * `patrol` va y viene por su pasillo, `digger` va de ladrillo en ladrillo y `chaser` corre detrás del rival más cercano.
 */
export type Brain = 'hunter' | 'patrol' | 'digger' | 'chaser';
export const ROUTINES: readonly Brain[] = ['patrol', 'digger', 'chaser'];

/**
 * Sus descuidos con las bombas de los rivales: solo las notan cuando les quedan `notice` ticks de mecha, y una parte
 * (`miss`, de 0 a 1) no la notan nunca. Las suyas y las de su equipo siempre las ven: no se queman solos.
 */
const CARELESS: Record<Exclude<Brain, 'hunter'>, { notice: number; miss: number }> = {
  patrol: { notice: 28, miss: 0.45 },
  digger: { notice: 42, miss: 0.2 },
  chaser: { notice: 26, miss: 0.35 },
};

function notices(m: Match, f: Fighter, b: Bomb): boolean {
  if (f.brain === 'hunter' || (m.fighter(b.owner)?.team ?? b.owner) === f.team) return true;
  const { notice, miss } = CARELESS[f.brain];
  // el despiste es con esa bomba, no a ratos: siempre sale lo mismo para el mismo bot y la misma bomba
  const luck = ((b.at * 37 + b.cell * 101 + (f.slot + 9) * 53) % 97) / 97;
  return b.at - m.tick <= notice && luck >= miss;
}

/** Casillas donde hay fuego o donde lo va a haber cuando exploten las bombas que ese bot ha notado. */
function dangerCells(m: Match, f: Fighter, extra?: { cell: number; range: number }): Set<number> {
  const out = new Set([...m.flames.map((x) => x.cell), ...m.falling(12)]);
  const known = m.bombs.filter((b) => notices(m, f, b));
  for (const b of extra ? [...known, extra] : known) {
    for (const cell of blast(m.field.grid, b.cell, b.range)) out.add(cell);
  }
  return out;
}

/** Primer paso del camino más corto hasta una casilla que cumpla `goal` (null: no hay camino). */
export function pathTo(
  m: Match,
  start: number,
  goal: (cell: number) => boolean,
  { maxSteps = 40, avoid }: { maxSteps?: number; avoid?: Set<number> } = {},
): Dir | null {
  const seen = new Set([start]);
  let edge: { cell: number; first: Dir | null }[] = [{ cell: start, first: null }];
  for (let n = 0; n < maxSteps && edge.length; n++) {
    const next: typeof edge = [];
    for (const { cell, first } of edge) {
      for (const dir of DIRS) {
        const to = neighbour(cell, dir);
        if (seen.has(to) || !m.walkable(to) || avoid?.has(to)) continue;
        seen.add(to);
        if (goal(to)) return first ?? dir;
        next.push({ cell: to, first: first ?? dir });
      }
    }
    edge = next;
  }
  return null;
}

interface View {
  m: Match;
  f: Fighter;
  here: number;
  danger: Set<number>;
  rivals: Set<number>;
  go: (dir: Dir) => void;
  safe: (dir: Dir) => boolean;
}

/** Decide el siguiente movimiento de un bot: primero ponerse a salvo de lo que ha visto y, si no, su rutina. */
export function thinkBot(m: Match, f: Fighter) {
  if (f.from !== f.to || f.queue.length) return;
  const here = f.from;
  const go = (dir: Dir) => m.step(f.slot, f.epoch, dir);

  const danger = dangerCells(m, f);
  if (danger.has(here)) {
    const burning = new Set(m.flames.map((x) => x.cell));
    const known = m.bombs.filter((b) => notices(m, f, b)).map((b) => ({ left: b.at - m.tick, cells: blast(m.field.grid, b.cell, b.range) }));
    const calm = new Set([...burning, ...known.filter((b) => !b.cells.includes(here)).flatMap((b) => b.cells)]);
    let out = pathTo(m, here, (c) => !danger.has(c), { avoid: calm });
    if (!out) {
      // Solo queda cruzar por donde va a estallar otra bomba. Si estalla antes de que le dé tiempo a pasar, mejor esperar a que lo haga
      out = pathTo(m, here, (c) => !danger.has(c), { avoid: burning });
      const soonest = (cell: number) => Math.min(Infinity, ...known.filter((b) => b.cells.includes(cell)).map((b) => b.left));
      const next = out && soonest(neighbour(here, out));
      if (next !== null && next < soonest(here) && next < (2.2 * TILE) / f.speed) return;
    }
    if (out) go(out);
    return;
  }
  if (f.rest-- > 0) return;
  const rivals = new Set(m.fighters.filter((x) => x.alive && x.team !== f.team).map((x) => m.cellOf(x)));
  const safe = (dir: Dir) => m.walkable(neighbour(here, dir)) && !danger.has(neighbour(here, dir));
  PLANS[f.brain]({ m, f, here, danger, rivals, go, safe });
}

/** Pone una bomba solo si después tiene a dónde huir. */
function plant({ m, f, here, danger }: View): boolean {
  if (m.activeBombs(f.slot) >= f.maxBombs) return false;
  const after = dangerCells(m, f, { cell: here, range: f.range });
  if (!pathTo(m, here, (c) => !after.has(c), { maxSteps: 5, avoid: danger })) return false;
  m.bomb(f.slot, f.epoch, here);
  return true;
}
const hitsRival = ({ m, f, here, rivals }: View) => blast(m.field.grid, here, f.range).some((c) => rivals.has(c));
const byBrick = (m: Match, cell: number) => DIRS.some((d) => m.field.grid[neighbour(cell, d)] === Cell.Brick);
const BACK: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

const PLANS: Record<Brain, (v: View) => void> = {
  hunter(v) {
    const { m, f, here, danger, rivals, go, safe } = v;
    f.rest = Math.floor(m.rng() * 6);
    if (m.activeBombs(f.slot) < f.maxBombs) {
      const wants = (hitsRival(v) && m.rng() < 0.7) || (byBrick(m, here) && m.rng() < 0.3);
      if (wants && plant(v)) return;
    }
    const open = DIRS.filter(safe);
    if (!open.length) return;
    const chase = m.rng() < 0.4 ? pathTo(m, here, (c) => rivals.has(c), { avoid: danger }) : null;
    if (chase) go(chase);
    else if (open.includes(f.dir) && m.rng() < 0.7) go(f.dir);
    else go(pick(m.rng, open));
  },

  // De punta a punta de su pasillo. En cada extremo se detiene, a veces abre paso y, tras unas vueltas, cambia de pasillo
  patrol(v) {
    const { m, f, here, go, safe } = v;
    if (hitsRival(v) && m.rng() < 0.2 && plant(v)) return;
    if (safe(f.dir)) return go(f.dir);
    f.rest = 8;
    if (byBrick(m, here) && m.rng() < 0.5 && plant(v)) return;
    const back = BACK[f.dir];
    const sides = DIRS.filter((d) => d !== f.dir && d !== back && safe(d));
    f.laps++;
    if (safe(back) && (f.laps % 4 || !sides.length)) go(back);
    else if (sides.length) go(pick(m.rng, sides));
  },

  // Va al ladrillo más cercano, le pone una bomba, espera a que estalle y sigue con otro
  digger(v) {
    const { m, f, here, danger, rivals, go, safe } = v;
    f.rest = 4;
    if (m.activeBombs(f.slot)) return;
    if ((byBrick(m, here) || (hitsRival(v) && m.rng() < 0.4)) && plant(v)) return;
    const brick = pathTo(m, here, (c) => byBrick(m, c), { avoid: danger });
    const open = DIRS.filter(safe);
    // desde aquí no tenía salida: prueba en otro sitio
    if (byBrick(m, here) && open.length && m.rng() < 0.5) return go(pick(m.rng, open));
    const way = brick ?? pathTo(m, here, (c) => rivals.has(c), { avoid: danger });
    if (way) go(way);
    else if (open.length) go(pick(m.rng, open));
  },

  // Derecho hacia el rival más cercano, sin mirar mucho por dónde pisa. Si no hay camino, lo abre
  chaser(v) {
    const { m, f, here, danger, rivals, go } = v;
    const way = pathTo(m, here, (c) => rivals.has(c), { avoid: danger });
    if (!way) return PLANS.digger(v);
    if (hitsRival(v) && m.rng() < 0.35 && plant(v)) return;
    go(way);
  },
};
