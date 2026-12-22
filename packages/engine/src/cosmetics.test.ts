import { describe, expect, it } from 'vitest';
import { GOALS, ITEMS, KINDS, RANKS, getItem, rankOf, wornItem } from './cosmetics';

describe('catálogo', () => {
  it('no repite objetos y cada tipo tiene algo gratis', () => {
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const kind of KINDS) expect(ITEMS.some((i) => i.kind === kind && i.price === 0)).toBe(true);
  });

  it('todo lo que no se vende se gana en algún reto, y los retos solo dan eso', () => {
    const prizes = GOALS.flatMap((g) => g.items);
    expect(prizes.sort()).toEqual(ITEMS.filter((i) => i.price === null).map((i) => i.id).sort());
  });

  it('dos objetos no comparten dibujo', () => {
    const cells = ITEMS.filter((i) => i.art && i.kind !== 'emote').map((i) => i.art!.join());
    expect(new Set(cells).size).toBe(cells.length);
  });

  it('lo que falta o no existe se ve como siempre', () => {
    expect(wornItem(undefined, 'bomb')).toBe(getItem('bomb:clasica'));
    expect(wornItem({ bomb: 'inventada' }, 'bomb')).toBe(getItem('bomb:clasica'));
    expect(wornItem({ bomb: 'cobalto' }, 'bomb').name).toBe('Cobalto');
  });

  it('los rangos suben con la experiencia', () => {
    expect(rankOf(0)).toMatchObject({ index: 0, name: 'Recluta', next: { name: 'Soldado', left: 100, progress: 0 } });
    expect(rankOf(200)).toMatchObject({ index: 1, next: { progress: 0.5 } });
    expect(rankOf(1e9)).toMatchObject({ index: RANKS.length - 1, next: null });
  });
});
