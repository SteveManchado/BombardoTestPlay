import { describe, expect, it } from 'vitest';
import { Cell, DIRS, Match, TICK_MS, createRng, pick, type ClientMsg, type Dir, type TickSnap } from '@bb/engine';
import { GameClient } from './client';

/** Una partida con la red simulada: cada mensaje tarda `ping` ± `jitter`, sin adelantarse unos a otros. */
function play({ ping, jitter, seed, secs }: { ping: number; jitter: number; seed: number; secs: number }) {
  const rng = createRng(seed);
  const match = new Match({ mode: 'pvp', seed, theme: 'grass', density: 0.5, items: ['speed', 'fire'], players: [{ slot: 1 }, { slot: 2 }] });
  match.tick = -1;
  type Mail<T> = { at: number; body: T };
  const up: Mail<ClientMsg>[] = [];
  const down: Mail<string>[] = [];
  let now = 0;
  const post = <T,>(box: Mail<T>[], body: T) => {
    const at = now + ping / 2 + rng() * jitter;
    box.push({ at: Math.max(at, box.at(-1)?.at ?? 0), body });
  };
  const game = new GameClient((m) => post(up, m));
  game.you = 1;

  let nextTick = 0;
  let held: Dir | null = null;
  let steps = 0;
  let corrections = 0;
  let deaths = 0;
  let epoch = 0;
  const FRAME = 1000 / 60;
  for (let f = 0; f < secs * 60; f++) {
    now += FRAME;
    while (up.length && up[0].at <= now) {
      const m = up.shift()!.body;
      if (m.t === 'step') {
        steps++;
        match.step(1, m.e, m.d);
      } else if (m.t === 'bomb') match.bomb(1, m.e, m.c);
    }
    while (nextTick <= now && !match.result) {
      match.advance();
      const snap = match.flush();
      deaths += (snap.ev ?? []).filter((e) => e.e === 'die' && e.slot === 1).length;
      post(down, JSON.stringify(snap));
      nextTick += TICK_MS;
    }
    const me = match.fighter(1)!;
    if (me.epoch !== epoch) {
      corrections++;
      epoch = me.epoch;
    }
    while (down.length && down[0].at <= now) game.receive(JSON.parse(down.shift()!.body) as TickSnap, now);

    // alguien que cambia de dirección a cada rato y suelta alguna bomba
    if (f % 11 === 0 && rng() < 0.6) {
      if (held) game.release(held);
      held = rng() < 0.85 ? pick(rng, DIRS) : null;
      if (held) game.press(held);
    }
    if (rng() < 0.004) game.placeBomb(now);
    game.frame(now, FRAME);
    if (match.result) break;
  }
  // al soltar todo, el navegador y el servidor tienen que acabar en la misma casilla
  game.releaseAll();
  for (let i = 0; i < 90; i++) {
    now += FRAME;
    while (up.length && up[0].at <= now) {
      const m = up.shift()!.body;
      if (m.t === 'step') match.step(1, m.e, m.d);
    }
    while (nextTick <= now && !match.result) {
      match.advance();
      post(down, JSON.stringify(match.flush()));
      nextTick += TICK_MS;
    }
    while (down.length && down[0].at <= now) game.receive(JSON.parse(down.shift()!.body) as TickSnap, now);
    game.frame(now, FRAME);
  }
  return { match, game, now, steps, corrections, deaths };
}

describe('tu movimiento adelantado', () => {
  for (const [ping, jitter] of [[0, 0], [80, 20], [200, 80]]) {
    it(`coincide con el servidor con ${ping} ms de ping y ${jitter} ms de variación`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        const r = play({ ping, jitter, seed, secs: 25 });
        expect(r.steps).toBeGreaterThan(5);
        // cada muerte cambia dos veces la época (caer y volver); lo demás serían tirones en pantalla
        expect(r.corrections - r.deaths * 2, `semilla ${seed}`).toBeLessThanOrEqual(1);
        const me = r.match.fighter(1)!;
        const seen = r.game.frame(r.now, 0)!.fighters.find((x) => x.slot === 1);
        if (me.alive && seen && !r.match.result) {
          const real = r.match.fighterSnap(me);
          expect([seen.x, seen.y], `semilla ${seed}`).toEqual([real.x, real.y]);
        }
        expect(r.match.field.grid[me.from]).toBe(Cell.Empty);
      }
    });
  }
});
