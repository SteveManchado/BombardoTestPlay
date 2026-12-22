'use client';

import { useState } from 'react';
import { ITEM_KINDS, Match, PALETTE, THEMES, TICK_MS } from '@bb/engine';
import { GameClient } from '@/lib/game/client';
import { Board } from './Board';

function newMatch() {
  const seed = Math.floor(Math.random() * 2 ** 32);
  return new Match({
    mode: 'pvp',
    seed,
    theme: THEMES[seed % THEMES.length],
    density: 0.5,
    items: ITEM_KINDS,
    players: [1, 2, 3, 4].map((slot) => ({ slot, bot: true })),
  });
}

/** Una partida de verdad entre cuatro bots, con el mismo motor que usa el servidor. */
export function Demo() {
  const [game] = useState(() => new GameClient(() => {}));
  const [run] = useState(() => ({ match: newMatch(), next: 0 }));

  const onFrame = (now: number) => {
    if (now - run.next > 500) run.next = now;
    while (run.next <= now) {
      if (run.match.result) {
        run.match = newMatch();
        game.reset();
      }
      // sin cuenta atrás: aquí nadie se está preparando
      if (run.match.tick < 0) run.match.tick = 0;
      run.match.advance();
      game.receive(run.match.flush(), now);
      run.next += TICK_MS;
    }
  };

  return <Board game={game} colorOf={(slot) => PALETTE[slot - 1]} onFrame={onFrame} label="Partida de muestra entre cuatro bots" />;
}
