import { ITEMS, type Item, type Kind } from '@bb/engine';
import { ART } from './art';

const BASE = ['iconos', 'enemigos', 'controles'];
/** Su dibujo ya existe. Los que esperan arte no se muestran en ningún sitio. */
export const isReady = (item: Item) => !item.art || BASE.includes(item.art[0]) || ART.includes(item.art[0]);
export const READY = ITEMS.filter(isReady);
export const hasSheet = (name: string) => ART.includes(name);

export const KIND_NAMES: Record<Kind, readonly [name: string, hint: string]> = {
  skin: ['Uniformes', 'Tu recluta en la partida, siempre con tu color'],
  bomb: ['Bombas', 'Las que dejas en el mapa'],
  fire: ['Explosiones', 'El color de tu fuego: todos lo ven'],
  emote: ['Reacciones', 'Para responder en plena partida'],
  face: ['Retratos', 'Tu cara en el ranking y en tu perfil'],
  frame: ['Marcos', 'El borde de tu retrato'],
  card: ['Tarjetas', 'El fondo de tu perfil público'],
  title: ['Títulos', 'Debajo de tu nombre'],
};
export const RARITY_NAMES = { comun: 'Común', raro: 'Raro', epico: 'Épico', legendario: 'Legendario' } as const;
