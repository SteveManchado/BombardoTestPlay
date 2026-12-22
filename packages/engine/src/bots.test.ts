import { describe, expect, it } from 'vitest';
import { FUSE_TICKS, Match, TICK_RATE, blast, enemiesAt } from './index';
import type { Brain } from './bots';

const BRAINS: Brain[] = ['hunter', 'patrol', 'digger', 'chaser'];

/** Un solo enemigo de ese tipo en el mapa, con una persona a la que no puede quemar. */
function alone(brain: Brain, seed: number) {
  const m = new Match({ mode: 'coop', seed, theme: 'wood', density: 0.5, items: [], players: [{ slot: 1 }], level: 3 });
  const f = m.fighters.find((x) => x.enemy && x.brain === brain)!;
  for (const x of m.fighters) if (x.enemy && x !== f) x.alive = false;
  m.fighter(1)!.shieldUntil = Infinity;
  return { m, f };
}

describe('personalidades de los bots', () => {
  it('hay uno listo como mucho, en la campaña y en la guerra', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const level of [1, 3, 9]) {
        const m = new Match({ mode: 'coop', seed, theme: 'wood', density: 0.5, items: [], players: [{ slot: 1 }], level });
        const enemies = m.fighters.filter((f) => f.enemy);
        expect(enemies).toHaveLength(enemiesAt(level));
        expect(enemies.filter((f) => f.brain === 'hunter').length).toBeLessThan(2);
      }
      const players = [1, 2, 3, 4, 5, 6, 7, 8].map((slot) => ({ slot, bot: slot > 1 }));
      const war = new Match({ mode: 'war', seed, theme: 'wood', density: 0.5, items: [], players });
      expect(war.fighters.filter((f) => f.bot && f.brain === 'hunter')).toHaveLength(1);
    }
  });

  it('ninguno se quema con sus propias bombas si nadie lo molesta', () => {
    for (const brain of BRAINS) {
      let bombs = 0;
      for (let seed = 1; seed <= 25; seed++) {
        const { m, f } = alone(brain, seed);
        while (m.tick < 60 * TICK_RATE) {
          m.advance();
          bombs += m.bombs.filter((b) => b.at === m.tick + FUSE_TICKS).length;
          expect(f.alive, `${brain} ${seed}`).toBe(true);
        }
      }
      // y no es porque se queden quietos
      expect(bombs, brain).toBeGreaterThan(100);
    }
  });

  it('los de rutina caen en las bombas de los jugadores bastante más que el listo', () => {
    const caught = (brain: Brain) => {
      let hits = 0;
      for (let seed = 1; seed <= 150; seed++) {
        const { m, f } = alone(brain, seed);
        while (m.tick < 300 + seed) m.advance();
        const spots = blast(m.field.grid, f.to, 1).filter((c) => c !== f.to && m.walkable(c));
        if (!spots.length) continue;
        m.bombs.push({ cell: spots[seed % spots.length], owner: 1, range: 2, at: m.tick + FUSE_TICKS });
        for (let i = 0; i < FUSE_TICKS + TICK_RATE && !m.result; i++) m.advance();
        if (!f.alive) hits++;
      }
      return hits;
    };
    const smart = caught('hunter');
    expect(caught('digger')).toBeGreaterThan(smart * 1.5);
    expect(caught('chaser')).toBeGreaterThan(smart * 1.5);
    expect(caught('patrol')).toBeGreaterThan(smart);
  });
});
