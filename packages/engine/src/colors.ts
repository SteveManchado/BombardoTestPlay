/** Los colores de siempre: los de los bots, y los que quedan de reserva en una sala. */
export const PALETTE = ['#d04648', '#4a8fe7', '#37b06b', '#f2c230', '#a566d6', '#35c4c9', '#ef8033', '#f27db4'] as const;

/** El favorito pinta el uniforme; el secundario se usa si en la sala alguien ya lleva uno muy parecido. */
export interface Colors {
  color: string;
  second: string;
}

/** Un color válido como #rrggbb, o null. Antes se guardaba el puesto en la paleta. */
export function asColor(raw: unknown): string | null {
  if (typeof raw === 'number') return PALETTE[raw] ?? null;
  return typeof raw === 'string' && /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : null;
}

export function asColors(main: unknown, second: unknown): Colors {
  const color = asColor(main) ?? PALETTE[0];
  return { color, second: asColor(second) ?? (alike(color, PALETTE[1]) ? PALETTE[0] : PALETTE[1]) };
}

export const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
export const toHex = (rgb: readonly number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** El color en OKLab, un espacio donde la distancia se parece a la diferencia que nota el ojo. */
function lab(hex: string) {
  const [r, g, b] = toRgb(hex).map((v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b);
  const m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b);
  const s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
function distance(a: string, b: string) {
  const [p, q] = [lab(a), lab(b)];
  // un tono más claro o más oscuro del mismo color se confunde más que otro color
  return Math.hypot((p[0] - q[0]) * 0.6, p[1] - q[1], p[2] - q[2]);
}
/** Se confundirían en plena partida. Los de la paleta están todos más lejos que esto entre sí. */
export const alike = (a: string, b: string) => distance(a, b) < 0.09;

/** El color que alguien lleva en una sala donde los demás ya llevan `taken`. */
export function pickColor({ color, second }: Colors, taken: readonly string[]): string {
  const free = [color, second].find((c) => !taken.some((t) => alike(c, t)));
  if (free) return free;
  const room = (c: string) => Math.min(...taken.map((t) => distance(c, t)));
  return PALETTE.reduce((best, c) => (room(c) > room(best) ? c : best));
}
