import { describe, expect, it } from 'vitest';
import { mergeSaved } from './auth';
import { cleanStats, type Saved } from './profile';

const local = (o: Partial<Saved> = {}): Saved => ({ name: 'Ana', color: '#112233', second: '#445566', stats: cleanStats({ battles: 3, wins: 1 }), account: null, wallet: null, ...o });
const remote = { username: 'Steve', color: 4, main_color: '#abcdef', second_color: '#123456', stats: { battles: 10, wins: 5 } };

describe('unir el perfil de este navegador con el de la cuenta', () => {
  it('una cuenta nueva conserva tu nombre y tus colores, y empieza su marcador de cero', () => {
    expect(mergeSaved(local(), null, 'u1')).toEqual({ ...local(), stats: cleanStats(null), account: 'u1' });
  });

  it('manda lo guardado en la cuenta', () => {
    expect(mergeSaved(local({ stats: cleanStats({ wins: 9999 }) }), remote, 'u1')).toMatchObject({ name: 'Steve', color: '#abcdef', second: '#123456', stats: { battles: 10, wins: 5 } });
  });

  it('lo de otra persona en el mismo navegador no pasa a tu cuenta', () => {
    expect(mergeSaved(local({ account: 'u2' }), null, 'u1')).toEqual({ name: '', color: '#d04648', second: '#4a8fe7', stats: cleanStats(null), account: 'u1', wallet: null });
  });

  it('un perfil de antes conserva el color de la paleta que tenía', () => {
    const old = { ...remote, color: 1, main_color: null, second_color: null };
    expect(mergeSaved(local(), old, 'u1')).toMatchObject({ color: '#4a8fe7', second: '#d04648' });
  });

  it('descarta marcadores inválidos', () => {
    expect(mergeSaved(local({ stats: cleanStats(null) }), { ...remote, stats: { battles: -4, wins: 'x', points: 1.5 } }, 'u1').stats).toEqual(cleanStats(null));
  });
});
