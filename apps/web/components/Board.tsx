'use client';

import { useEffect, useRef, useState } from 'react';
import { TILE, wornItem, type Look } from '@bb/engine';
import type { GameClient } from '@/lib/game/client';
import { T, draw } from '@/lib/game/render';
import { loadSprites } from '@/lib/game/sprites';

/** El tablero: dibuja la partida en cada fotograma. `onFrame` corre justo antes de dibujar. */
export function Board({
  game,
  colorOf,
  lookOf,
  onFrame,
  label,
}: {
  game: GameClient;
  colorOf: (slot: number) => number;
  lookOf?: (slot: number) => Look | undefined;
  onFrame?: (now: number) => void;
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const live = useRef({ colorOf, lookOf, onFrame });
  live.current = { colorOf, lookOf, onFrame };

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    let raf = 0;
    let stopped = false;
    // las chispas, del color de cada explosión
    game.sparks = (owner) => wornItem(live.current.lookOf?.(owner), 'fire').ramp?.slice(1, 4);
    loadSprites().then(
      (sprites) => {
        let last = performance.now();
        let camera: number | null = null;
        const loop = () => {
          if (stopped) return;
          raf = requestAnimationFrame(loop);
          const now = performance.now();
          live.current.onFrame?.(now);
          const step = now - last;
          const scene = game.frame(now, step);
          last = now;
          if (!scene) return;
          const [width, height] = [scene.field.cols * T, scene.field.rows * T];
          if (ctx.canvas.width !== width || ctx.canvas.height !== height) Object.assign(ctx.canvas, { width, height });
          // En pantallas estrechas el mapa grande no cabe entero: la vista te sigue
          const hidden = ctx.canvas.clientWidth - ctx.canvas.parentElement!.clientWidth;
          const me = game.you ? scene.fighters.find((f) => f.slot === game.you) : scene.fighters[0];
          if (hidden <= 1) camera = 0;
          else if (me || camera === null) {
            const center = (((me?.x ?? 0) + TILE / 2) / (scene.field.cols * TILE)) * ctx.canvas.clientWidth;
            const goal = Math.max(0, Math.min(hidden, center - (ctx.canvas.clientWidth - hidden) / 2));
            camera = camera === null ? goal : camera + (goal - camera) * Math.min(1, step / 120);
          }
          ctx.canvas.style.transform = camera ? `translateX(${-camera}px)` : '';
          draw(ctx, sprites, scene, now, { you: game.you, colorOf: live.current.colorOf, lookOf: live.current.lookOf });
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
