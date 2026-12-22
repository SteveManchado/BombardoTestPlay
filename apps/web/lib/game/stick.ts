import type { Dir } from '@bb/engine';

/** Por debajo de esta distancia (en píxeles) el pulgar está quieto. */
export const DEAD_ZONE = 12;
/** Cuánto se aleja el pulgar antes de arrastrar el centro con él: así dar la vuelta siempre es corto. */
export const REACH = 56;

/**
 * Hacia dónde apunta el pulgar, de menos a más importante. En diagonal salen dos direcciones: se
 * camina por la principal y, si está tapada, por la otra. Por eso las esquinas se toman solas
 */
export function aim(dx: number, dy: number, before: readonly Dir[] = []): Dir[] {
  if (Math.hypot(dx, dy) < DEAD_ZONE) return [];
  const [ax, ay] = [Math.abs(dx), Math.abs(dy)];
  const last = before.at(-1);
  // Cerca de la diagonal se queda con el eje que ya llevaba, para que no tiemble
  const wide = last === 'left' || last === 'right' ? ax * 1.25 > ay : last ? ax > ay * 1.25 : ax > ay;
  const h: Dir = dx > 0 ? 'right' : 'left';
  const v: Dir = dy > 0 ? 'down' : 'up';
  const both = Math.min(ax, ay) > Math.max(ax, ay) * 0.5;
  if (wide) return both ? [v, h] : [h];
  return both ? [h, v] : [v];
}
