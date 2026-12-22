import { describe, expect, it } from 'vitest';
import { Room, RuleError } from './index';

function room(n: number, mode: 'pvp' | 'coop' = 'pvp') {
  const r = new Room('ABCDE');
  for (let i = 1; i <= n; i++) r.join(`s${i}`, `Jug${i}`, 0, mode);
  return r;
}

describe('sala', () => {
  it('reparte puestos y colores sin repetir', () => {
    const r = room(4);
    expect(r.members.map((m) => m.slot)).toEqual([1, 2, 3, 4]);
    expect(new Set(r.members.map((m) => m.color)).size).toBe(4);
    expect(() => r.join('s5', 'X', 0, 'pvp')).toThrow(RuleError);
  });

  it('nunca muestra el identificador secreto de nadie', () => {
    expect(JSON.stringify(room(2).viewFor('s1'))).not.toMatch(/"s[12]"/);
  });

  it('no deja tomar un color ocupado', () => {
    const r = room(2);
    r.profile('s2', 'Ana', 0);
    expect(r.member('s2')).toMatchObject({ name: 'Ana', color: 1 });
  });

  it('solo empieza el anfitrión, con dos jugadores o más y todos listos', () => {
    const solo = room(1);
    expect(() => solo.start('s1', 1)).toThrow('al menos 2');
    const r = room(2);
    expect(() => r.start('s1', 1)).toThrow('listos');
    r.ready('s2', true);
    expect(() => r.start('s2', 1)).toThrow('anfitrión');
    r.start('s1', 1);
    expect(r.phase).toBe('playing');
    expect(() => r.join('s3', 'Tarde', 0, 'pvp')).toThrow('ya empezó');
  });

  it('la campaña se puede jugar en solitario y es para dos como mucho', () => {
    const r = room(1, 'coop');
    r.start('s1', 1);
    expect(r.match!.fighters.filter((f) => f.bot)).toHaveLength(3);
    const full = room(3);
    expect(() => full.setMode('s1', 'coop')).toThrow(RuleError);
  });

  it('si el anfitrión se va, hereda otra persona', () => {
    const r = room(3);
    r.leave('s1');
    expect(r.hostId).toBe('s2');
  });

  it('se puede volver tras un corte; pasado el tiempo, se pierde el puesto', () => {
    const r = room(2);
    r.ready('s2', true);
    r.start('s1', 1);
    r.offline('s2', 1000);
    expect(r.sweep(5000, 30_000)).toHaveLength(0);
    expect(r.join('s2', '', 0, 'pvp').slot).toBe(2);
    r.offline('s2', 6000);
    expect(r.sweep(40_000, 30_000)).toHaveLength(1);
    expect(r.phase).toBe('over');
    expect(r.viewFor('s1').result).toMatchObject({ winner: 1, reason: 'abandoned' });
    r.again('s1');
    expect(r.phase).toBe('lobby');
  });

  it('ignora ajustes inventados', () => {
    const r = room(1);
    r.configure('s1', { density: 99, theme: 'x' as never, items: ['fire', 'nuke' as never] });
    expect(r.settings).toEqual({ theme: 'random', density: 0.25, items: ['fire'] });
  });
});
