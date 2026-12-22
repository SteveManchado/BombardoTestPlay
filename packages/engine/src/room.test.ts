import { describe, expect, it } from 'vitest';
import { EmptyRoomError, PALETTE, asColors, HOST_IDLE_SECONDS, MIN_MATCH_TICKS, OVER_SECONDS, Room, RuleError, cleanText, type Mode } from './index';

const RED = asColors('#d04648', '#4a8fe7');

function room(n: number, mode: Mode = 'pvp') {
  const r = new Room('ABCDE');
  for (let i = 1; i <= n; i++) r.join(`s${i}`, `Jug${i}`, RED, mode, true);
  return r;
}
function playing(n: number, mode: Mode = 'pvp') {
  const r = room(n, mode);
  for (const m of r.members) r.ready(m.id, true);
  r.start('s1', 1);
  return r;
}
function ticks(r: Room, n: number) {
  for (let i = 0; i < n; i++) r.advance();
}
/** Termina la partida: gana el puesto 1. */
function finish(r: Room) {
  ticks(r, 91);
  r.match!.fighter(1)!.score = 10;
  ticks(r, 1);
}

describe('sala', () => {
  it('reparte puestos y colores sin repetir', () => {
    const r = room(4);
    expect(r.members.map((m) => m.slot)).toEqual([1, 2, 3, 4]);
    expect(new Set(r.members.map((m) => m.color)).size).toBe(4);
    expect(r.join('s5', 'X', RED, 'pvp')).toBeNull();
    expect(r.viewFor('s5')).toMatchObject({ you: 0, watching: 1 });
    r.leave('s2');
    expect(r.member('s5')?.slot).toBe(2);
  });

  it('nunca muestra el identificador secreto de nadie', () => {
    expect(JSON.stringify(room(2).viewFor('s1'))).not.toMatch(/"s[12]"/);
  });

  it('con un color parecido al de otro, usa el secundario', () => {
    const r = room(2);
    r.profile('s2', 'Ana', RED);
    expect(r.member('s2')).toMatchObject({ name: 'Ana', color: '#4a8fe7' });
  });

  it('un bot le cede su color a la persona que llega', () => {
    const r = room(1);
    r.addBot('s1');
    const bot = r.members.find((m) => m.bot)!;
    r.join('s2', 'Ana', { color: bot.color, second: '#000000' }, 'pvp');
    expect(r.member('s2')?.color).not.toBe('#000000');
    expect(PALETTE).toContain(bot.color);
    expect(new Set(r.members.map((m) => m.color)).size).toBe(3);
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
    expect(r.join('s3', 'Tarde', RED, 'pvp')).toBeNull();
    expect(r.viewFor('s3').you).toBe(0);
  });

  it('la campaña se puede jugar en solitario y es para dos como mucho', () => {
    const r = room(1, 'coop');
    r.start('s1', 1);
    expect(r.match!.fighters.filter((f) => f.bot)).toHaveLength(2);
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
    expect(r.join('s2', '', RED, 'pvp')?.slot).toBe(2);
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

  it('por equipos reparte parejo, deja cambiarse y no empieza si están desparejos', () => {
    const r = room(4, 'teams');
    expect(r.members.map((m) => m.team)).toEqual([1, 2, 1, 2]);
    expect(r.max).toBe(8);
    for (const m of r.members) r.ready(m.id, true);
    expect(r.blocked()).toBeNull();
    r.joinTeam('s2', 1);
    expect(r.blocked()).toMatch(/desparejos/);
    for (const id of ['s5', 's6']) expect(r.join(id, id, RED, 'pvp')?.team).toBe(2);
    r.joinTeam('s4', 1);
    expect(() => r.joinTeam('s5', 1)).toThrow('completo');
  });

  it('en la guerra caben 8 con colores distintos, y no se puede bajar a un modo donde no caben', () => {
    const r = room(8, 'war');
    expect(new Set(r.members.map((m) => m.color)).size).toBe(8);
    for (let i = 9; i <= 16; i++) expect(r.join(`s${i}`, 'X', RED, 'war')).toBeNull();
    expect(() => r.join('s17', 'X', RED, 'war')).toThrow('llena');
    expect(() => r.setMode('s1', 'pvp')).toThrow('4 jugadores');
    r.setMode('s1', 'teams');
    expect(r.members.filter((m) => m.team === 1)).toHaveLength(4);
  });
});

describe('nadie se queda atascado', () => {
  it('un código mal escrito no crea una sala', () => {
    const r = new Room('ABCDE');
    expect(() => r.join('s1', 'Ana', RED, 'pvp')).toThrow(EmptyRoomError);
    expect(r.empty).toBe(true);
  });

  it('el anfitrión puede sacar a quien no está listo, y no vuelve a entrar', () => {
    const r = room(3);
    expect(() => r.kick('s2', 3)).toThrow('anfitrión');
    expect(() => r.kick('s1', 1)).toThrow(RuleError);
    expect(r.kick('s1', 2).name).toBe('Jug2');
    expect(r.member('s2')).toBeUndefined();
    expect(() => r.join('s2', 'Jug2', RED, 'pvp', true)).toThrow('te sacó');
  });

  it('si todos están listos y el anfitrión no responde, hereda otra persona', () => {
    const r = room(3);
    r.idle(1000);
    r.ready('s2', true);
    r.ready('s3', true);
    expect(r.idle(2000)).toBeNull();
    r.touch('s1');
    expect(r.idle(HOST_IDLE_SECONDS * 1000 + 1000)).toBeNull();
    expect(r.idle(2 * HOST_IDLE_SECONDS * 1000 + 1000)?.notice).toMatch('Jug2');
    expect(r.hostId).toBe('s2');
    expect(r.blocked()).toMatch('listos');
  });

  it('la revancha empieza cuando todos los presentes la piden, y entra quien miraba', () => {
    const r = playing(2);
    r.join('s3', 'Tarde', RED, 'pvp');
    finish(r);
    expect(r.phase).toBe('over');
    r.ready('s1', true);
    expect(r.rematch(2)).toBe(false);
    r.ready('s2', true);
    expect(r.rematch(2)).toBe(true);
    expect(r.phase).toBe('playing');
    expect(r.member('s3')?.slot).toBe(3);
    expect(r.match!.fighters).toHaveLength(3);
  });

  it('si nadie decide, todos vuelven a la sala', () => {
    const r = playing(2);
    finish(r);
    r.ready('s2', true);
    expect(r.idle(1000)).toBeNull();
    expect(r.idle(1000 + OVER_SECONDS * 1000)).toEqual({});
    expect(r.phase).toBe('lobby');
    expect(r.member('s2')?.ready).toBe(true);
  });
});

describe('bots', () => {
  it('completan la sala y ceden el puesto a las personas', () => {
    const r = room(1);
    for (let i = 0; i < 3; i++) r.addBot('s1');
    expect(() => r.addBot('s1')).toThrow('puestos');
    expect(r.blocked()).toBeNull();
    r.join('s2', 'Ana', RED, 'pvp');
    expect(r.members.filter((m) => m.bot)).toHaveLength(2);
    r.kick('s1', r.members.find((m) => m.bot)!.slot);
    r.setMode('s1', 'coop');
    expect(r.members.map((m) => m.bot)).toEqual([false, false]);
  });

  it('nunca son anfitriones ni mantienen viva una sala vacía', () => {
    const r = room(2);
    r.addBot('s1');
    r.leave('s1');
    expect(r.hostId).toBe('s2');
    r.leave('s2');
    expect(r.empty).toBe(true);
    expect(r.members).toHaveLength(0);
  });
});

describe('resultados', () => {
  const signed = (n: number, mode: Mode = 'pvp') => {
    const r = playing(n, mode);
    for (const m of r.members) r.identify(m.id, `u${m.slot}`);
    return r;
  };

  it('los anota el servidor, una sola vez, solo a quien tiene cuenta', () => {
    const r = playing(2);
    r.identify('s1', 'u1');
    finish(r);
    expect(r.takeRecords()).toEqual([{ account: 'u1', mode: 'pvp', won: true, points: 10, level: 0 }]);
    expect(r.takeRecords()).toEqual([]);
    expect(r.viewFor('s1').result?.counts).toBe(true);
  });

  it('irse a media partida es una derrota, y ganar porque se fueron enseguida no cuenta', () => {
    const r = signed(2);
    ticks(r, 100);
    r.leave('s2');
    expect(r.takeRecords()).toEqual([{ account: 'u2', mode: 'pvp', won: false, points: 0, level: 0 }]);
    expect(r.viewFor('s1').result?.counts).toBe(false);
    const long = signed(2);
    ticks(long, 91 + MIN_MATCH_TICKS);
    long.leave('s2');
    expect(long.takeRecords().map((x) => [x.account, x.won])).toEqual([['u2', false], ['u1', true]]);
  });

  it('contra puros bots, o contra tu propia cuenta, no suma', () => {
    const r = room(1);
    r.addBot('s1');
    r.start('s1', 1);
    r.identify('s1', 'u1');
    finish(r);
    expect(r.takeRecords()).toEqual([]);
    const two = room(2);
    for (const id of ['s1', 's2']) two.identify(id, 'u1');
    two.ready('s2', true);
    two.start('s1', 1);
    finish(two);
    expect(two.takeRecords()).toEqual([]);
  });

  it('superar la campaña sube de nivel; perderla lo repite', () => {
    const r = signed(1, 'coop');
    ticks(r, 91);
    for (const f of r.match!.fighters) if (f.enemy) f.alive = false;
    ticks(r, 1);
    expect(r.takeRecords()).toMatchObject([{ won: true, level: 1 }]);
    r.ready('s1', true);
    expect(r.rematch(2)).toBe(true);
    expect(r.level).toBe(2);
    ticks(r, 91);
    Object.assign(r.match!.fighter(1)!, { alive: false, lives: 0 });
    ticks(r, 1);
    r.ready('s1', true);
    r.rematch(3);
    expect(r.level).toBe(2);
  });
});

it('los nombres no parten un emoji ni aceptan otra cosa que texto', () => {
  expect(cleanText('ABCDEFGHI😀X', 10)).toBe('ABCDEFGHI😀');
  expect(cleanText({ toString: 1 }, 10)).toBe('');
});

describe('cosméticos', () => {
  it('los demás ven lo que lleva, y su cuenta solo si el perfil es público', () => {
    const r = new Room('ABCDE');
    r.join('a', 'Ana', RED, 'pvp', true);
    r.join('b', 'Beto', RED, 'pvp');
    r.identify('a', 'cuenta-a', { bomb: 'cobalto' }, true);
    r.identify('b', 'cuenta-b', { fire: 'neon' }, false);
    const [ana, beto] = r.viewFor('b').players;
    expect(ana).toMatchObject({ look: { bomb: 'cobalto' }, uid: 'cuenta-a' });
    expect(beto).toMatchObject({ look: { fire: 'neon' } });
    expect(beto.uid).toBeUndefined();
  });

  it('solo reacciona con lo que tiene, y durante la partida', () => {
    const r = new Room('ABCDE');
    r.join('a', 'Ana', RED, 'coop', true);
    expect(r.emote('a', 'trofeo')).toBeNull();
    r.start('a', 1);
    expect(r.emote('a', 'trofeo')).toBe(1);
    expect(r.emote('a', 'risa')).toBeNull();
    r.identify('a', 'cuenta-a', { emotes: ['risa'] }, true);
    expect(r.emote('a', 'risa')).toBe(1);
    expect(r.emote('a', 'inventada')).toBeNull();
    expect(r.emote('otro', 'trofeo')).toBeNull();
  });
});
