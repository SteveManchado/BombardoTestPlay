import { Cell, DIRS, FUSE_TICKS, TICK_RATE, TILE, colOf, neighbour, rowOf, wornItem, type Dir, type Look } from '@bb/engine';
import type { Scene } from './client';
import {
  DEATH,
  DEBRIS,
  ENEMY_COL,
  ENEMY_ROW,
  FUSE,
  FUSE_LAST,
  IDLE,
  ITEM,
  MAP_ROW,
  STAIN,
  WALK,
  bombNow,
  emoteNow,
  cellPos,
  fireNow,
  flamePos,
  heroNow,
  type Pos,
  type Sprites,
} from './sprites';

/** El motor mide en casillas de 32; aquí se dibujan a 64, que es la resolución del arte. */
const S = 2;
export const T = TILE * S;
/** Cuánto sobresalen los personajes por encima de su casilla. */
const LIFT = 7;
/** Tamaño de los trozos que saltan de una explosión. */
const CHIP = 28;
/** Giro de los brazos de la explosión, en el orden de DIRS (arriba, abajo, izquierda, derecha). */
const TURN = [-Math.PI / 2, Math.PI / 2, 0, 0];

export interface DrawOptions {
  you: number;
  colorOf: (slot: number) => string;
  /** Los cosméticos de cada quien. */
  lookOf?: (slot: number) => Look | undefined;
}

export function draw(ctx: CanvasRenderingContext2D, sprites: Sprites, scene: Scene, now: number, { you, colorOf, lookOf }: DrawOptions) {
  const { bombs, enemies, maps } = sprites;
  const fireOf = (owner: number) => fireNow(worn(owner, 'fire')) ?? sprites.fire;
  const worn = (slot: number, kind: 'skin' | 'bomb' | 'fire') => wornItem(lookOf?.(slot), kind).key;
  // el lienzo puede venir ampliado: las medidas de aquí no cambian
  const zoom = ctx.canvas.width / (scene.field.cols * T);
  ctx.setTransform(zoom, 0, 0, zoom, 0, 0);
  const hero = (slot: number) => heroNow(worn(slot, 'skin'), colorOf(slot));
  /** Dibuja una casilla de una hoja de 4×4 en coordenadas del motor. */
  const put = (img: HTMLImageElement | HTMLCanvasElement | undefined, [c, r]: Pos, x: number, y: number, flip = false) => {
    if (!img) return;
    const size = img.width / 4;
    const dx = Math.round(x * S);
    const dy = Math.round(y * S);
    ctx.imageSmoothingEnabled = size > T * zoom;
    if (!flip) return ctx.drawImage(img, c * size, r * size, size, size, dx, dy, T, T);
    ctx.save();
    ctx.translate(dx + T, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(img, c * size, r * size, size, size, 0, 0, T, T);
    ctx.restore();
  };
  const at = (img: HTMLImageElement | HTMLCanvasElement, pos: Pos, cell: number, dy = 0) => put(img, pos, colOf(cell) * TILE, rowOf(cell) * TILE + dy);
  const row = MAP_ROW[scene.field.theme];
  ctx.imageSmoothingQuality = 'high';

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

  // Lo que dejó la explosión en el suelo
  for (const p of scene.puffs) {
    if (p.kind !== 'stain') continue;
    ctx.globalAlpha = Math.min(1, (1 - p.t) * 2);
    at(fireOf(p.owner), STAIN[p.t < 0.7 ? 0 : 1], p.cell);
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
    const dy = last || b.left > FUSE_TICKS - 3 ? -1 : 0;
    const look = bombNow(worn(b.owner, 'bomb'));
    // se pide ya, para que esté cuando estalle
    fireNow(worn(b.owner, 'fire'));
    if (look?.cell) shapedBomb(ctx, look.sheet, look.cell, (colOf(b.cell) + 0.5) * T, (rowOf(b.cell) + 1) * T + dy * S, now, last);
    else at(look?.sheet ?? bombs, last ? FUSE_LAST[Math.floor(now / 90) % 2] : FUSE[Math.floor(now / 250) % 2], b.cell, dy);
  }
  const centers = new Set(scene.flames.filter((f) => f.shape === 0).map((f) => f.cell));
  // Primero los brazos: el centro de cada explosión va encima
  for (const f of [...scene.flames].sort((a, b) => b.shape - a.shape)) {
    const fire = fireOf(f.owner);
    if (f.shape === 0) {
      at(fire, flamePos('center', f.left), f.cell);
      continue;
    }
    const dir = (f.shape - 1) % 4;
    const size = fire.width / 4;
    const piece = (part: 'arm' | 'tip', x: number) => {
      const [c, r] = flamePos(part, f.left);
      ctx.drawImage(fire, c * size, r * size, size, size, x, -T / 2, T, T);
    };
    ctx.save();
    ctx.translate((colOf(f.cell) + 0.5) * T, (rowOf(f.cell) + 0.5) * T);
    // hacia la izquierda es el mismo dibujo en espejo: girado quedaría cabeza abajo
    if (dir === 2) ctx.scale(-1, 1);
    else ctx.rotate(TURN[dir]);
    ctx.imageSmoothingEnabled = size > T * zoom;
    // bajo el centro, medio brazo más: así no queda ningún hueco
    if (centers.has(neighbour(f.cell, DIRS[dir ^ 1]))) piece('arm', -T);
    piece(f.shape > 4 ? 'tip' : 'arm', -T / 2);
    ctx.restore();
  }
  for (const p of scene.puffs) {
    ctx.globalAlpha = Math.min(1, (1 - p.t) * 1.6);
    if (p.kind === 'brick') at(bombs, DEBRIS, p.cell, -p.t * 6);
  }
  for (const p of scene.particles) {
    ctx.globalAlpha = Math.min(1, p.life * 4);
    if (p.chip) {
      const chip = fireNow(p.chip.fire) ?? sprites.fire;
      const size = chip.width / 4;
      const [c, r] = cellPos(p.chip.cell);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(chip, c * size, r * size, size, size, Math.round(p.x * S) - CHIP / 2, Math.round(p.y * S) - CHIP / 2, CHIP, CHIP);
      continue;
    }
    ctx.fillStyle = p.color;
    ctx.fillRect(Math.round(p.x * S), Math.round(p.y * S), 6, 6);
  }
  ctx.globalAlpha = 1;

  for (const d of scene.deaths) {
    if (d.enemy) {
      ctx.globalAlpha = Math.min(1, (1 - d.t) * 3);
      put(enemies, [3, ENEMY_ROW[d.enemy]], d.x, d.y - LIFT);
      ctx.globalAlpha = 1;
    } else put(hero(d.slot), DEATH[Math.min(DEATH.length - 1, Math.floor(d.t * 5))], d.x, d.y - LIFT);
  }
  for (const f of [...scene.fighters].sort((a, b) => a.y - b.y)) {
    if (f.shield) ctx.globalAlpha = Math.floor(now / 90) % 2 ? 0.35 : 0.85;
    const flip = f.dir === 'left';
    if (f.enemy) {
      // un solo dibujo por lado: el paso se nota en el rebote
      const hop = f.moving ? Math.abs(Math.sin(now / 90 + f.slot)) * 2.5 : 0;
      put(enemies, [ENEMY_COL[f.dir], ENEMY_ROW[f.enemy]], f.x, f.y - LIFT - hop, flip);
    } else put(hero(f.slot), heroPose(f.dir, f.moving, now), f.x, f.y - LIFT, flip);
    ctx.globalAlpha = 1;
    if (f.slot === you) marker(ctx, (f.x + TILE / 2) * S, (f.y - LIFT + bob) * S, colorOf(f.slot));
  }
  for (const e of scene.emotes) bubble(ctx, e.key, (e.x + TILE / 2) * S, (e.y - LIFT) * S, e.t);
  for (const d of scene.deaths) if (d.mine) plusOne(ctx, (d.x + TILE / 2) * S, (d.y - 14 - d.t * 18) * S);
}

function heroPose(dir: Dir, moving: boolean, now: number): Pos {
  const steps = WALK[dir];
  return moving ? steps[Math.floor(now / 95) % steps.length] : IDLE[dir];
}

/** Una bomba con forma propia: un solo dibujo que late y, en el último segundo, destella. */
function shapedBomb(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number }, [c, r]: Pos, x: number, y: number, now: number, last: boolean) {
  const size = img.width / 4;
  const beat = last ? (Math.floor(now / 90) % 2 ? 1.12 : 0.98) : Math.floor(now / 250) % 2 ? 1.03 : 0.97;
  ctx.save();
  if (last && Math.floor(now / 90) % 2) ctx.filter = 'brightness(1.7)';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, c * size, r * size, size, size, Math.round(x - (T * beat) / 2), Math.round(y - T * beat), Math.round(T * beat), Math.round(T * beat));
  ctx.restore();
}

/** Una reacción en su globo, sobre la cabeza. */
function bubble(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, t: number) {
  const art = emoteNow(key);
  if (!art) return;
  const px = 4;
  const size = 52;
  const half = size / 2 + px * 2;
  const pop = Math.min(1, t * 12);
  // que no se salga del tablero por arriba ni por los lados
  const cx = Math.max(half, Math.min(ctx.canvas.width / ctx.getTransform().a - half, Math.round(x)));
  const top = Math.max(px, Math.round(y) - half * 2 - px * 3);
  ctx.save();
  ctx.globalAlpha = Math.min(1, (1 - t) * 6);
  ctx.translate(cx, top + half);
  ctx.scale(pop, pop);
  ctx.fillStyle = '#222034';
  ctx.fillRect(-half, -half + px, half * 2, half * 2 - px * 2);
  ctx.fillRect(-half + px, -half, half * 2 - px * 2, half * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-half + px, -half + px, half * 2 - px * 2, half * 2 - px * 2);
  ctx.fillRect(-px * 1.5, half - px, px * 3, px * 2);
  const from = art.sheet.width / 4;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(art.sheet, art.cell[0] * from, art.cell[1] * from, from, from, -size / 2, -size / 2, size, size);
  ctx.restore();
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
