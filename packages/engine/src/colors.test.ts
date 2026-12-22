import { describe, expect, it } from 'vitest';
import { PALETTE, alike, asColor, asColors, pickColor } from './colors';

describe('colores', () => {
  it('acepta #rrggbb y los puestos de la paleta de antes, y nada más', () => {
    expect(asColor('#AbCdEf')).toBe('#abcdef');
    expect(asColor(1)).toBe(PALETTE[1]);
    for (const bad of ['red', '#fff', '#12345g', '#1234567', 8, -1, 1.5, null, {}]) expect(asColor(bad)).toBeNull();
  });

  it('el secundario de quien no eligió nunca se parece al favorito', () => {
    expect(asColors(undefined, undefined)).toEqual({ color: PALETTE[0], second: PALETTE[1] });
    expect(asColors(1, null)).toEqual({ color: PALETTE[1], second: PALETTE[0] });
  });

  it('los de la paleta no se confunden entre sí', () => {
    PALETTE.forEach((a, i) => PALETTE.forEach((b, j) => expect(alike(a, b)).toBe(i === j)));
  });

  it('los tonos vecinos se confunden, y los colores distintos no', () => {
    for (const [a, b] of [['#d04648', '#d01818'], ['#ff0000', '#c01010'], ['#101010', '#2a2a2a'], ['#4a8fe7', '#3a78d8'], ['#ffffff', '#e8e8f0']]) expect(alike(a, b), `${a} ${b}`).toBe(true);
    for (const [a, b] of [['#ff0000', '#ff8800'], ['#000000', '#ffffff'], ['#0000ff', '#00ffff'], ['#d04648', '#f27db4'], ['#00ff00', '#ffff00']]) expect(alike(a, b), `${a} ${b}`).toBe(false);
  });

  it('usa el favorito, el secundario si alguien lleva uno parecido, y si no el que más se distinga', () => {
    const mine = { color: '#ff0000', second: '#0000ff' };
    expect(pickColor(mine, [])).toBe('#ff0000');
    expect(pickColor(mine, ['#00ff00'])).toBe('#ff0000');
    expect(pickColor(mine, ['#f01010'])).toBe('#0000ff');
    const other = pickColor(mine, ['#f01010', '#1010f0']);
    expect(PALETTE).toContain(other);
    expect(alike(other, '#f01010') || alike(other, '#1010f0')).toBe(false);
  });
});
