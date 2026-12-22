import { ITEMS, toHex, toRgb, type Item, type Kind } from '@bb/engine';
import { ART } from './art';

const BASE = ['iconos', 'enemigos', 'controles'];
/** Su dibujo ya existe. Los que esperan arte no se muestran en ningún sitio. */
export const isReady = (item: Item) => !item.art || BASE.includes(item.art[0]) || item.art[0] in ART;
export const READY = ITEMS.filter(isReady);
export const hasSheet = (name: string) => name in ART;
/** La dirección de una lámina de /arte. */
export const artUrl = (name: string) => ART[name] ?? `/arte/${name}.png`;

/** El mismo color, aclarado si hace falta para que se lea sobre los fondos oscuros. */
export function legible(hex: string) {
  let rgb: number[] = toRgb(hex);
  while (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 < 95) rgb = rgb.map((v) => v + (255 - v) * 0.12);
  return toHex(rgb);
}

/** Cómo vuelan los trozos de cada explosión con dibujo propio: positivo caen, negativo suben. */
export const PULL: Record<string, number> = {
  agua: 520,
  slime: 420,
  caramelo: 480,
  palomitas: 380,
  burbujas: -160,
  confeti: 90,
  flores: 70,
  tinta: 460,
  cristal: 540,
  galaxia: -60,
};

export const KIND_NAMES: Record<Kind, readonly [name: string, hint: string]> = {
  skin: ['Uniformes', 'Tu recluta en la partida, siempre con tu color favorito'],
  bomb: ['Bombas', 'Las que dejas en el mapa'],
  fire: ['Explosiones', 'Con qué revienta tu bomba: todos lo ven'],
  emote: ['Reacciones', 'Para responder en plena partida'],
  face: ['Retratos', 'Tu cara en el ranking y en tu perfil'],
  frame: ['Marcos', 'El borde de tu retrato'],
  card: ['Tarjetas', 'El fondo de tu perfil público'],
  title: ['Títulos', 'Debajo de tu nombre'],
};
export const RARITY_NAMES = { comun: 'Común', raro: 'Raro', epico: 'Épico', legendario: 'Legendario' } as const;
