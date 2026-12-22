'use client';

import { useEffect, useRef, useState } from 'react';
import type { GameClient } from '@/lib/game/client';
import { T, draw } from '@/lib/game/render';
import { loadSprites } from '@/lib/game/sprites';

/** El tablero: dibuja la partida en cada fotograma. `onFrame` corre justo antes de dibujar. */
export function Board({
  game,
  colorOf,
  onFrame,
  label,
}: {
  game: GameClient;
  colorOf: (slot: number) => number;
  onFrame?: (now: number) => void;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const live = useRef({ colorOf, onFrame });
  live.current = { colorOf, onFrame };

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    let raf = 0;
    let stopped = false;
    loadSprites().then(
      (sprites) => {
        let last = performance.now();
        const loop = () => {
          if (stopped) return;
          raf = requestAnimationFrame(loop);
          const now = performance.now();
          live.current.onFrame?.(now);
          const scene = game.frame(now, now - last);
          last = now;
          if (!scene) return;
          const [width, height] = [scene.field.cols * T, scene.field.rows * T];
          if (ctx.canvas.width !== width || ctx.canvas.height !== height) Object.assign(ctx.canvas, { width, height });
          draw(ctx, sprites, scene, now, { you: game.you, colorOf: live.current.colorOf });
        };
        loop();
      },
      () => setFailed(true),
    );
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, [game]);

  return (
    <>
      <canvas ref={canvas} role="img" aria-label={label} />
      {failed && <p className="veil">No se pudieron cargar los dibujos. Recarga la página</p>}
    </>
  );
}
