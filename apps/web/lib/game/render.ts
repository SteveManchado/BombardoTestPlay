import { COLS, Cell, ROWS, TILE, colOf, rowOf } from '@bb/engine';
import { COLORS, ENEMY_COLOR } from '../config';
import type { Scene } from './client';
import { BOMB, DEATH, FLAME, IDLE, ITEM, SCENERY, WALK, type Sprites } from './sprites';

export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;

export interface DrawOptions {
  you: number;
  colorOf: (slot: number) => number;
}

export function draw(ctx: CanvasRenderingContext2D, sprites: Sprites, scene: Scene, now: number, { you, colorOf }: DrawOptions) {
  const put = (img: CanvasImageSource, pos: readonly [number, number], x: number, y: number) =>
    ctx.drawImage(img, pos[0] * TILE, pos[1] * TILE, TILE, TILE, Math.round(x), Math.round(y), TILE, TILE);
  const { base } = sprites;
  const look = SCENERY[scene.field.theme];
  ctx.imageSmoothingEnabled = false;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = scene.cells[r * COLS + c];
      const pos = cell === Cell.Wall ? look.wall : cell === Cell.Brick ? look.brick : look.floor;
      put(base, pos, c * TILE, r * TILE);
    }
  }
  const bob = Math.sin(now / 160) * 2;
  for (const [cell, kind] of scene.field.items) put(base, ITEM[kind], colOf(cell) * TILE, rowOf(cell) * TILE + bob);
  const fuse = BOMB[Math.floor(now / 250) % BOMB.length];
  for (const cell of scene.bombs) put(base, fuse, colOf(cell) * TILE, rowOf(cell) * TILE);
  for (const f of scene.flames) {
    put(base, FLAME[(Math.floor(now / 120) + (f.center ? 0 : 1)) % FLAME.length], colOf(f.cell) * TILE, rowOf(f.cell) * TILE);
  }
  for (const p of scene.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 4);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), 3, 3);
  }
  ctx.globalAlpha = 1;

  const sheet = (slot: number) => sprites.tinted[slot < 0 ? ENEMY_COLOR : colorOf(slot)] ?? base;
  for (const d of scene.deaths) put(sheet(d.slot), DEATH[Math.min(DEATH.length - 1, Math.floor(d.t * DEATH.length))], d.x, d.y - 8);
  for (const f of [...scene.fighters].sort((a, b) => a.y - b.y)) {
    if (f.shield) ctx.globalAlpha = Math.floor(now / 90) % 2 ? 0.35 : 0.85;
    const steps = WALK[f.dir];
    const pos = f.moving ? steps[Math.floor(now / 130) % steps.length] : IDLE[f.dir];
    const y = f.y - 8;
    if (f.dir === 'left') {
      ctx.save();
      ctx.translate(Math.round(f.x) + TILE, 0);
      ctx.scale(-1, 1);
      put(sheet(f.slot), pos, 0, y);
      ctx.restore();
    } else put(sheet(f.slot), pos, f.x, y);
    ctx.globalAlpha = 1;
    if (f.slot === you) marker(ctx, f.x + TILE / 2, y - 4 + bob, COLORS[colorOf(f.slot)]?.hex ?? '#fff');
  }
}

/** La flecha sobre tu cabeza. */
function marker(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - 6, y - 7);
  ctx.lineTo(x + 6, y - 7);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#222034';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
}
