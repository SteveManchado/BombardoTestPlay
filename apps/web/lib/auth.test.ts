import { describe, expect, it } from 'vitest';
import { mergeSaved } from './auth';
import { cleanStats, type Saved } from './profile';

const local = (o: Partial<Saved> = {}): Saved => ({ name: 'Ana', color: 2, stats: cleanStats({ battles: 3, wins: 1 }), account: null, ...o });
const remote = { username: 'Steve', color: 4, stats: { battles: 10, wins: 5 } };

describe('unir el perfil de este navegador con el de la cuenta', () => {
  it('una cuenta nueva se queda con lo que jugaste como invitado', () => {
    expect(mergeSaved(local(), null, 'u1')).toEqual({ ...local(), account: 'u1' });
  });

  it('lo jugado como invitado se suma una sola vez', () => {
    const first = mergeSaved(local(), remote, 'u1');
    expect(first).toMatchObject({ name: 'Steve', color: 4, stats: { battles: 13, wins: 6 } });
    const again = mergeSaved(first, { ...remote, stats: first.stats }, 'u1');
    expect(again.stats).toEqual(first.stats);
  });

  it('si algo no alcanzó a guardarse, no se pierde', () => {
    expect(mergeSaved(local({ account: 'u1', stats: cleanStats({ battles: 12 }) }), remote, 'u1').stats).toMatchObject({ battles: 12, wins: 5 });
  });

  it('lo de otra persona en el mismo navegador no pasa a tu cuenta', () => {
    expect(mergeSaved(local({ account: 'u2' }), null, 'u1')).toEqual({ name: '', color: 0, stats: cleanStats(null), account: 'u1' });
  });

  it('descarta marcadores inválidos', () => {
    expect(mergeSaved(local({ stats: cleanStats(null) }), { ...remote, stats: { battles: -4, wins: 'x', points: 1.5 } }, 'u1').stats).toEqual(cleanStats(null));
  });
});
