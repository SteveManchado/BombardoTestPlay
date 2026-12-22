import { describe, expect, it } from 'vitest';
import { aim } from './stick';

describe('palanca táctil', () => {
  it('no se mueve con el pulgar casi quieto', () => {
    expect(aim(5, -8)).toEqual([]);
  });
  it('apunta a los cuatro lados', () => {
    expect([aim(40, 3), aim(-40, 3), aim(3, 40), aim(3, -40)]).toEqual([['right'], ['left'], ['down'], ['up']]);
  });
  it('en diagonal da la principal al final y la otra como alternativa', () => {
    expect(aim(40, 28)).toEqual(['down', 'right']);
    expect(aim(-20, -40)).toEqual(['up']);
    expect(aim(-28, -40)).toEqual(['left', 'up']);
  });
  it('cerca de la diagonal conserva la dirección que llevaba', () => {
    expect(aim(38, 40, ['right']).at(-1)).toBe('right');
    expect(aim(40, 38, ['down']).at(-1)).toBe('down');
    expect(aim(20, 40, ['right']).at(-1)).toBe('down');
  });
});
