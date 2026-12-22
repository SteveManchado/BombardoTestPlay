import { PALETTE, getItem, toRgb, type Dir, type EnemyKind, type ItemKind, type Theme } from '@bb/engine';
import { artUrl } from '../looks';

/** Posición en una hoja de 4×4: [columna, fila]. */
export type Pos = readonly [number, number];

export const ITEM: Record<ItemKind, Pos> = { fire: [0, 3], bomb: [1, 3], speed: [2, 3] };
export const FUSE: readonly Pos[] = [[0, 0], [1, 0]];
/** El último segundo antes de estallar. */
export const FUSE_LAST: readonly Pos[] = [[2, 0], [3, 0]];
/**
 * La hoja de una explosión, `explosion-*`: cada fila es una animación de 4 cuadros (nace, llena, se rompe, se
 * acaba) y la última trae dos trozos que vuelan y la mancha del suelo, entera y secándose. Los brazos y las
 * puntas están dibujados hacia la derecha.
 */
const FLAME_ROW = { center: 0, arm: 1, tip: 2 } as const;
export type FlamePart = keyof typeof FLAME_ROW;
/**
 * El cuadro que toca. `left`: de 1 (recién encendida) a 0. Quema hasta el final, así que tiene que verse hasta el
 * final: el último cuadro, casi vacío, dura solo un instante.
 */
export const flamePos = (part: FlamePart, left: number): Pos => [left > 0.85 ? 0 : left > 0.4 ? 1 : left > 0.1 ? 2 : 3, FLAME_ROW[part]];
export const STAIN: readonly Pos[] = [[2, 3], [3, 3]];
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

type Sheet = HTMLImageElement | HTMLCanvasElement;

export interface Sprites {
  bombs: HTMLImageElement;
  /** La explosión de siempre. */
  fire: HTMLImageElement;
  enemies: HTMLImageElement;
  maps: HTMLImageElement;
}

const images = new Map<string, Promise<HTMLImageElement>>();
/** Una lámina de /arte. Se descarga una sola vez, y solo si alguien la lleva puesta. */
export function loadSheet(name: string): Promise<HTMLImageElement> {
  const old = images.get(name);
  if (old) return old;
  const next = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      images.delete(name);
      reject(new Error(`No se pudo cargar ${name}`));
    };
    img.src = artUrl(name);
  });
  images.set(name, next);
  return next;
}

let loading: Promise<Sprites> | null = null;

export function loadSprites(): Promise<Sprites> {
  loading ??= Promise.all([loadSheet('bombas'), loadSheet('explosion-fuego'), loadSheet('enemigos'), loadSheet('mapas'), heroSheet('recluta', PALETTE[0])]).then(
    ([bombs, fire, enemies, maps]) => ({ bombs, fire, enemies, maps }),
  );
  loading.catch(() => (loading = null));
  return loading;
}

/** Las láminas pintadas que se recuerdan: de sobra para una sala llena. */
const KEEP = 48;
/** Guarda lo ya preparado: `get` responde al momento (o undefined mientras carga) y `load` espera. */
function wardrobe(make: (key: string) => Promise<Sheet>) {
  const ready = new Map<string, Sheet>();
  const busy = new Map<string, Promise<Sheet>>();
  const load = (key: string) => {
    let job = busy.get(key);
    if (!job && busy.size >= KEEP) {
      const oldest = busy.keys().next().value!;
      busy.delete(oldest);
      ready.delete(oldest);
    }
    if (!job) {
      job = make(key).then((sheet) => (ready.set(key, sheet), sheet));
      busy.set(key, job);
      // si falló, se vuelve a intentar más tarde: mientras, se ve lo de siempre
      job.catch(() => setTimeout(() => busy.delete(key), 5000));
    }
    return job;
  };
  return {
    load,
    get(key: string) {
      const sheet = ready.get(key);
      if (!sheet) load(key).catch(() => {});
      return sheet;
    },
  };
}

const artOf = (id: string) => getItem(id)?.art?.[0];

// mezclar un color pasa por muchos tonos: no se guardan todos
const heroes = wardrobe(async (key) => {
  const [skin, color] = key.split('/');
  return repaint(await loadSheet(artOf(`skin:${skin}`) ?? 'recluta'), tint(color));
});
/** Un uniforme con el color de su jugador. */
export const heroSheet = (skin: string, color: string) => heroes.load(`${skin}/${color}`);
/** Lo mismo, sin esperar: mientras llega, el recluta. */
export const heroNow = (skin: string, color: string) => heroes.get(`${skin}/${color}`) ?? heroes.get(`recluta/${color}`);

const bombs = wardrobe(async (key) => repaint(await loadSheet('bombas'), paintBomb(getItem(`bomb:${key}`)!.ramp!), [0, 0, 4, 1]));
const fires = wardrobe(async (key) => {
  const paint = paintFire(getItem(`fire:${key}`)!.ramp!);
  // la quemadura del suelo se queda como está
  return repaint(repaint(await loadSheet('explosion-fuego'), paint, [0, 0, 4, 3]), paint, [0, 3, 2, 1]);
});
const sheets = wardrobe(loadSheet);

/** La hoja y la casilla de una bomba con forma propia, o la hoja de siempre pintada de otro color. */
export function bombNow(key: string): { sheet: Sheet; cell?: Pos } | null {
  const item = getItem(`bomb:${key}`);
  if (!item || !(item.art || item.ramp)) return null;
  const sheet = item.art ? sheets.get(item.art[0]) : bombs.get(key);
  return sheet ? { sheet, cell: item.art && cellPos(item.art[1]) } : null;
}
/** La explosión de alguien: con dibujo propio o la de siempre, pintada de otro color. null: la de siempre. */
export function fireNow(key: string): Sheet | null {
  const item = getItem(`fire:${key}`);
  return (item?.art ? sheets.get(item.art[0]) : item?.ramp && fires.get(key)) || null;
}
export function emoteNow(key: string): { sheet: Sheet; cell: Pos } | null {
  const art = getItem(`emote:${key}`)?.art;
  const sheet = art && sheets.get(art[0]);
  return sheet ? { sheet, cell: cellPos(art[1]) } : null;
}
export const cellPos = (cell: number): Pos => [cell % 4, cell >> 2];

/** Espera a que esté listo todo lo que hace falta para dibujar un objeto. */
export async function loadLook(kind: 'bomb' | 'fire', key: string) {
  const item = getItem(`${kind}:${key}`);
  await loadSprites();
  if (item?.art) await sheets.load(item.art[0]);
  else if (item?.ramp) await (kind === 'bomb' ? bombs : fires).load(key);
}

type Rgb = [number, number, number];
/** Devuelve el color nuevo de un píxel, o null para dejarlo como está. */
type Paint = (r: number, g: number, b: number) => Rgb | null;

function repaint(img: Sheet, paint: Paint, [c, r, w, h] = [0, 0, 4, 4]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const size = img.width / 4;
  const data = ctx.getImageData(c * size, r * size, w * size, h * size);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const color = px[i + 3] ? paint(px[i], px[i + 1], px[i + 2]) : null;
    if (color) px.set(color, i);
  }
  ctx.putImageData(data, c * size, r * size);
  return canvas;
}

/** Cambia los rojos del uniforme por otro color, respetando luces y sombras. */
function tint(hex: string): Paint {
  // ni el negro ni el blanco puros: se perderían los pliegues de la ropa
  const own = toRgb(hex);
  const lift = Math.max(0, 55 - Math.max(...own));
  const rgb = own.map((v) => Math.min(225, v + lift));
  // 190: el rojo medio del dibujo queda justo en el color elegido. Con más verde que azul es piel, madera u oro
  return (r, g, b) => (r <= g * 1.5 || r <= b * 1.5 || g - b > r * 0.12 ? null : (rgb.map((v) => Math.min(255, (v * r) / 190)) as Rgb));
}

/** Un color de la escala, de oscuro (0) a claro (1). */
function along(ramp: readonly string[]) {
  const stops = ramp.map(toRgb);
  return (t: number): Rgb => {
    const at = Math.max(0, Math.min(1, t)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(at));
    return stops[i].map((v, k) => v + (stops[i + 1][k] - v) * (at - i)) as Rgb;
  };
}
const light = (r: number, g: number, b: number) => (r + g + b) / 765;

/** El cuerpo de la bomba es gris azulado; la mecha y la chispa se quedan como están. */
function paintBomb(ramp: readonly string[]): Paint {
  const pick = along(ramp);
  return (r, g, b) => (light(r, g, b) < 0.07 || r > b + 12 ? null : pick((light(r, g, b) - 0.07) * 1.9));
}
/** Todo lo que arde: del rojo oscuro al blanco. */
function paintFire(ramp: readonly string[]): Paint {
  const pick = along(ramp);
  return (r, g, b) => (r < b * 1.25 && light(r, g, b) < 0.8 ? null : pick((light(r, g, b) - 0.12) * 1.2));
}
