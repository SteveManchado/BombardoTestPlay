import type { Dir, EnemyKind, ItemKind, Theme } from '@bb/engine';
import { COLORS } from '../config';

/** Posición en una hoja de 4×4: [columna, fila]. */
export type Pos = readonly [number, number];

export const ITEM: Record<ItemKind, Pos> = { fire: [0, 3], bomb: [1, 3], speed: [2, 3] };
export const FUSE: readonly Pos[] = [[0, 0], [1, 0]];
/** El último segundo antes de estallar. */
export const FUSE_LAST: readonly Pos[] = [[2, 0], [3, 0]];
/** Cada trozo de la explosión, encendido y apagándose. Los brazos están dibujados hacia la derecha. */
export const FLAME = {
  center: [[0, 1], [1, 1]],
  arm: [[2, 1], [3, 1]],
  tip: [[0, 2], [1, 2]],
} as const satisfies Record<string, readonly [Pos, Pos]>;
export const SMOKE: Pos = [2, 2];
export const DEBRIS: Pos = [3, 2];

/** Fila de cada mapa: suelo, muro, ladrillo y ladrillo roto. */
export const MAP_ROW: Record<Theme, number> = { grass: 0, wood: 1, desert: 2, snow: 3 };
/** Fila de cada enemigo: de frente, de espaldas, de lado y destruido. */
export const ENEMY_ROW: Record<EnemyKind, number> = { mine: 0, tank: 1, robot: 2, wheel: 3 };
export const ENEMY_COL: Record<Dir, number> = { down: 0, up: 1, right: 2, left: 2 };

export const DEATH: readonly Pos[] = [[0, 3], [1, 3], [2, 3], [3, 3]];
export const CHEER: Pos = [3, 0];
const walk = (row: number): readonly Pos[] => [[1, row], [0, row], [2, row], [0, row]];
export const IDLE: Record<Dir, Pos> = { down: [0, 0], up: [0, 1], left: [0, 2], right: [0, 2] };
export const WALK: Record<Dir, readonly Pos[]> = { down: walk(0), up: walk(1), left: walk(2), right: walk(2) };

export interface Sprites {
  bombs: HTMLImageElement;
  enemies: HTMLImageElement;
  maps: HTMLImageElement;
  /** El recluta con el uniforme de cada color. */
  hero: HTMLCanvasElement[];
}

function load(name: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar ${name}`));
    img.src = `/arte/${name}.png`;
  });
}

let loading: Promise<Sprites> | null = null;

export function loadSprites(): Promise<Sprites> {
  loading ??= Promise.all(['bombas', 'enemigos', 'mapas', 'recluta'].map(load)).then(([bombs, enemies, maps, hero]) => ({
    bombs,
    enemies,
    maps,
    hero: COLORS.map((c) => tint(hero, c.hex)),
  }));
  loading.catch(() => (loading = null));
  return loading;
}

/** Cambia los rojos del uniforme por otro color, respetando luces y sombras. */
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
    // 190: el rojo medio del dibujo queda justo en el color elegido
    for (let k = 0; k < 3; k++) px[i + k] = Math.min(255, (rgb[k] * r) / 190);
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}
