import { DIRS, blast, neighbour, type Dir } from './field';
import type { Fighter, Match } from './match';
import { pick } from './rng';

/** Casillas donde hay fuego o donde lo va a haber cuando exploten las bombas puestas. */
export function dangerCells(m: Match, extra?: { cell: number; range: number }): Set<number> {
  const out = new Set([...m.flames.map((f) => f.cell), ...m.falling(12)]);
  for (const b of extra ? [...m.bombs, extra] : m.bombs) {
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

/** Decide el siguiente movimiento de un bot: huir, poner bomba, perseguir o pasear. */
export function thinkBot(m: Match, f: Fighter) {
  if (f.from !== f.to || f.queue.length) return;
  const here = f.from;
  const go = (dir: Dir) => m.step(f.slot, f.epoch, dir);

  const danger = dangerCells(m);
  if (danger.has(here)) {
    const burning = new Set(m.flames.map((x) => x.cell));
    const out = pathTo(m, here, (c) => !danger.has(c), { avoid: burning });
    if (out) go(out);
    return;
  }
  if (f.rest-- > 0) return;
  f.rest = Math.floor(m.rng() * 6);

  const rivals = new Set(m.fighters.filter((x) => x.alive && x.team !== f.team).map((x) => m.cellOf(x)));
  if (m.activeBombs(f.slot) < f.maxBombs) {
    const reach = blast(m.field.grid, here, f.range);
    const hitsRival = reach.some((c) => rivals.has(c));
    const nextToBrick = DIRS.some((d) => m.field.grid[neighbour(here, d)] === 2);
    if ((hitsRival && m.rng() < 0.7) || (nextToBrick && m.rng() < 0.3)) {
      const after = dangerCells(m, { cell: here, range: f.range });
      if (pathTo(m, here, (c) => !after.has(c), { maxSteps: 5 })) {
        m.bomb(f.slot, f.epoch, here);
        return;
      }
    }
  }

  const safe = DIRS.filter((d) => {
    const to = neighbour(here, d);
    return m.walkable(to) && !danger.has(to);
  });
  if (!safe.length) return;
  const chase = m.rng() < 0.4 ? pathTo(m, here, (c) => rivals.has(c), { avoid: danger }) : null;
  if (chase) go(chase);
  else if (safe.includes(f.dir) && m.rng() < 0.7) go(f.dir);
  else go(pick(m.rng, safe));
}
