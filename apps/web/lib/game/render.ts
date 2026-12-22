import { Cell, FUSE_TICKS, TICK_RATE, TILE, colOf, rowOf, type Dir } from '@bb/engine';
import { COLORS } from '../config';
import type { Scene } from './client';
import {
  DEATH,
  DEBRIS,
  ENEMY_COL,
  ENEMY_ROW,
  FLAME,
  FUSE,
  FUSE_LAST,
  IDLE,
  ITEM,
  MAP_ROW,
  SMOKE,
  WALK,
  type Pos,
  type Sprites,
} from './sprites';

/** El motor mide en casillas de 32; aquí se dibujan a 64, que es la resolución del arte. */
const S = 2;
export const T = TILE * S;
/** Cuánto sobresalen los personajes por encima de su casilla. */
const LIFT = 7;
/** Giro de los brazos de la explosión, en el orden de DIRS (arriba, abajo, izquierda, derecha). */
const TURN = [-Math.PI / 2, Math.PI / 2, Math.PI, 0];

export interface DrawOptions {
  you: number;
  colorOf: (slot: number) => number;
}

export function draw(ctx: CanvasRenderingContext2D, sprites: Sprites, scene: Scene, now: number, { you, colorOf }: DrawOptions) {
  const { bombs, enemies, maps, hero } = sprites;
  /** Dibuja una casilla de una hoja de 4×4 en coordenadas del motor. */
  const put = (img: HTMLImageElement | HTMLCanvasElement, [c, r]: Pos, x: number, y: number, flip = false) => {
    const size = img.width / 4;
    const dx = Math.round(x * S);
    const dy = Math.round(y * S);
    if (!flip) return ctx.drawImage(img, c * size, r * size, size, size, dx, dy, T, T);
    ctx.save();
    ctx.translate(dx + T, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(img, c * size, r * size, size, size, 0, 0, T, T);
    ctx.restore();
  };
  const at = (img: HTMLImageElement, pos: Pos, cell: number, dy = 0) => put(img, pos, colOf(cell) * TILE, rowOf(cell) * TILE + dy);
  const row = MAP_ROW[scene.field.theme];
  ctx.imageSmoothingEnabled = false;

  scene.cells.forEach((cell, i) => {
    if (colOf(i) >= scene.field.cols) return;
    at(maps, [0, row], i);
    if (cell !== Cell.Empty) at(maps, [cell === Cell.Wall ? 1 : 2, row], i);
  });
  for (const p of scene.puffs) {
    if (p.kind !== 'brick') continue;
    ctx.globalAlpha = Math.min(1, (1 - p.t) * 2);
    at(maps, [3, row], p.cell);
    ctx.globalAlpha = 1;
  }

  // Muerte súbita: la sombra avisa dónde cae el siguiente muro
  scene.field.warn?.forEach((cell, i) => {
    ctx.fillStyle = `rgb(34 32 52 / ${(0.6 - i * 0.15) * (Math.floor(now / 100) % 2 ? 1 : 0.6)})`;
    ctx.fillRect(colOf(cell) * T, rowOf(cell) * T, T, T);
  });

  const bob = Math.sin(now / 160) * 1.5;
  for (const [cell, kind] of scene.field.items) at(bombs, ITEM[kind], cell, bob);
  for (const b of scene.bombs) {
    const last = b.left < TICK_RATE;
    at(bombs, last ? FUSE_LAST[Math.floor(now / 90) % 2] : FUSE[Math.floor(now / 250) % 2], b.cell, last || b.left > FUSE_TICKS - 3 ? -1 : 0);
  }
  // Primero los brazos: el centro de cada explosión va encima
  for (const f of [...scene.flames].sort((a, b) => b.shape - a.shape)) {
    const frame = f.left > 0.35 ? 0 : 1;
    if (f.shape === 0) {
      at(bombs, FLAME.center[frame], f.cell);
      continue;
    }
    ctx.save();
    ctx.translate((colOf(f.cell) + 0.5) * T, (rowOf(f.cell) + 0.5) * T);
    ctx.rotate(TURN[(f.shape - 1) % 4]);
    const [c, r] = (f.shape > 4 ? FLAME.tip : FLAME.arm)[frame];
    ctx.drawImage(bombs, c * T, r * T, T, T, -T / 2, -T / 2, T, T);
    ctx.restore();
  }
  for (const p of scene.puffs) {
    ctx.globalAlpha = Math.min(1, (1 - p.t) * 1.6);
    if (p.kind === 'brick') at(bombs, DEBRIS, p.cell, -p.t * 6);
    else if (p.t > 0.45) at(bombs, SMOKE, p.cell, -(p.t - 0.45) * 16);
  }
  for (const p of scene.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 4);
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x * S), Math.round(p.y * S), 6, 6);
  }
  ctx.globalAlpha = 1;

  for (const d of scene.deaths) {
    if (d.enemy) {
      ctx.globalAlpha = Math.min(1, (1 - d.t) * 3);
      put(enemies, [3, ENEMY_ROW[d.enemy]], d.x, d.y - LIFT);
      ctx.globalAlpha = 1;
    } else put(hero[colorOf(d.slot)], DEATH[Math.min(DEATH.length - 1, Math.floor(d.t * 5))], d.x, d.y - LIFT);
  }
  for (const f of [...scene.fighters].sort((a, b) => a.y - b.y)) {
    if (f.shield) ctx.globalAlpha = Math.floor(now / 90) % 2 ? 0.35 : 0.85;
    const flip = f.dir === 'left';
    if (f.enemy) {
      // un solo dibujo por lado: el paso se nota en el rebote
      const hop = f.moving ? Math.abs(Math.sin(now / 90 + f.slot)) * 2.5 : 0;
      put(enemies, [ENEMY_COL[f.dir], ENEMY_ROW[f.enemy]], f.x, f.y - LIFT - hop, flip);
    } else put(hero[colorOf(f.slot)], heroPose(f.dir, f.moving, now), f.x, f.y - LIFT, flip);
    ctx.globalAlpha = 1;
    if (f.slot === you) marker(ctx, (f.x + TILE / 2) * S, (f.y - LIFT + bob) * S, COLORS[colorOf(f.slot)]?.hex ?? '#fff');
  }
  for (const d of scene.deaths) if (d.mine) plusOne(ctx, (d.x + TILE / 2) * S, (d.y - 14 - d.t * 18) * S);
}

function heroPose(dir: Dir, moving: boolean, now: number): Pos {
  const steps = WALK[dir];
  return moving ? steps[Math.floor(now / 95) % steps.length] : IDLE[dir];
}

/** El «+1» que sube desde quien eliminaste, en píxeles. */
function plusOne(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const px = 6;
  const draw = (dx: number, dy: number, color: string) => {
    ctx.fillStyle = color;
    for (const [c, r, w, h] of [[0, 2, 3, 1], [1, 1, 1, 3], [5, 0, 1, 5], [4, 1, 1, 1]]) {
      ctx.fillRect(Math.round(x) + (c - 3) * px + dx, Math.round(y) + r * px + dy, w * px, h * px);
    }
  };
  for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4]]) draw(dx, dy, '#222034');
  draw(0, 0, '#fbf236');
}

/** La flecha sobre tu cabeza, hecha de píxeles. */
function marker(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  const px = 4;
  const left = Math.round(x);
  const top = Math.round(y) - px * 3;
  ctx.fillStyle = '#222034';
  for (let i = 0; i < 4; i++) ctx.fillRect(left - px * (4 - i), top + px * i - px, px * (8 - i * 2), px * 2);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) ctx.fillRect(left - px * (3 - i), top + px * i, px * (6 - i * 2), px);
}
