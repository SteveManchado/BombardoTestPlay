import type { Dir, ItemKind, Theme } from '@bb/engine';
import { COLORS } from '../config';

/** Posición en la hoja (columna, fila); cada dibujo mide 32×32. */
type Pos = readonly [number, number];

export const ITEM: Record<ItemKind, Pos> = { fire: [0, 4], bomb: [1, 4], speed: [2, 4] };
export const SCENERY: Record<Theme, { floor: Pos; wall: Pos; brick: Pos }> = {
  grass: { floor: [0, 1], wall: [0, 0], brick: [1, 0] },
  wood: { floor: [1, 1], wall: [2, 0], brick: [6, 4] },
};
export const BOMB: readonly Pos[] = [[0, 2], [1, 2]];
export const FLAME: readonly Pos[] = [[3, 4], [4, 4]];
export const DEATH: readonly Pos[] = [[6, 2], [3, 3], [4, 3], [5, 3]];
export const IDLE: Record<Dir, Pos> = { down: [3, 0], up: [3, 2], left: [6, 0], right: [6, 0] };
const SIDE: readonly Pos[] = [[3, 1], [4, 1], [5, 1]];
export const WALK: Record<Dir, readonly Pos[]> = {
  down: [[4, 0], [3, 0], [5, 0]],
  up: [[4, 2], [3, 2], [5, 2]],
  left: SIDE,
  right: SIDE,
};

export interface Sprites {
  base: HTMLImageElement;
  /** La misma hoja con el muñeco pintado de cada color. */
  tinted: HTMLCanvasElement[];
}

let loading: Promise<Sprites> | null = null;

export function loadSprites(): Promise<Sprites> {
  return (loading ??= new Promise((resolve, reject) => {
    const base = new Image();
    base.onload = () => resolve({ base, tinted: COLORS.map((c) => tint(base, c.hex)) });
    base.onerror = () => {
      loading = null;
      reject(new Error('No se pudieron cargar los dibujos'));
    };
    base.src = '/sprites.png';
  }));
}

/** Cambia los rojos del muñeco por otro color, respetando luces y sombras. */
function tint(img: HTMLImageElement, hex: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = data.data;
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    if (!px[i + 3] || r <= px[i + 1] * 1.5 || r <= px[i + 2] * 1.5) continue;
    for (let k = 0; k < 3; k++) px[i + k] = Math.min(255, (rgb[k] * r) / 172);
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}
