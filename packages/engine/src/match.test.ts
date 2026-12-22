import { describe, expect, it } from 'vitest';
import {
  COUNTDOWN_TICKS,
  Cell,
  FALL_TICKS,
  FUSE_TICKS,
  LIVES,
  MODES,
  Match,
  QUEUE_MAX,
  RESPAWN_TICKS,
  SHIELD_TICKS,
  SPEED_BASE,
  SUDDEN_DELAY,
  TICK_RATE,
  TILE,
  THEMES,
  blast,
  cellAt,
  colOf,
  createRng,
  flameCells,
  generateField,
  isWall,
  rowOf,
  spiral,
  type Dir,
  type MatchOptions,
} from './index';
import { pathTo } from './bots';

const START = cellAt(1, 1);

function newMatch(o: Partial<MatchOptions> = {}, open = true) {
  const m = new Match({
    mode: 'pvp',
    seed: 7,
    theme: 'grass',
    density: 0.25,
    items: ['fire', 'bomb', 'speed'],
    players: [{ slot: 1 }, { slot: 2 }],
    ...o,
  });
  if (open) {
    // mapa despejado, con un solo ladrillo lejos para que no se cambie de mapa
    m.field.grid = m.field.grid.map((c) => (c === Cell.Brick ? Cell.Empty : c));
    m.field.grid[cellAt(7, 5)] = Cell.Brick;
    m.field.hidden.clear();
  }
  run(m, COUNTDOWN_TICKS);
  return m;
}
function run(m: Match, ticks: number) {
  for (let i = 0; i < ticks; i++) m.advance();
}
const p = (m: Match, slot = 1) => m.fighter(slot)!;
const step = (m: Match, dir: Dir, slot = 1) => m.step(slot, p(m, slot).epoch, dir);
const bomb = (m: Match, slot = 1) => m.bomb(slot, p(m, slot).epoch, m.cellOf(p(m, slot)));
function put(m: Match, slot: number, cell: number) {
  const f = p(m, slot);
  f.from = f.to = cell;
  f.progress = 0;
}

describe('mapa', () => {
  it('rodea el campo de muros y deja libres las salidas', () => {
    for (let seed = 0; seed < 50; seed++) {
      const { grid, hidden } = generateField(createRng(seed), { cols: 15, rows: 11, density: 0.5, items: ['fire'], spawns: [START] });
      for (let c = 0; c < 15; c++) for (let r = 0; r < 11; r++) if (isWall(c, r, 15, 11)) expect(grid[cellAt(c, r)]).toBe(Cell.Wall);
      for (const cell of [START, cellAt(2, 1), cellAt(1, 2), cellAt(3, 1), cellAt(1, 3)]) expect(grid[cell]).toBe(Cell.Empty);
      for (const cell of hidden.keys()) expect(grid[cell]).toBe(Cell.Brick);
    }
  });

  it('la explosión se frena en los muros y en el primer ladrillo', () => {
    const m = newMatch();
    m.field.grid[cellAt(3, 1)] = Cell.Brick;
    const cells = blast(m.field.grid, START, 5);
    expect(cells).toContain(cellAt(3, 1));
    expect(cells).not.toContain(cellAt(4, 1));
    expect(cells).toContain(cellAt(1, 6));
    expect(cells).not.toContain(cellAt(1, 0));
  });
});

describe('forma de la explosión', () => {
  it('cada brazo termina en una punta que mira hacia afuera', () => {
    const m = newMatch();
    const at = (cell: number) => flameCells(m.field.grid, START, 2).find((f) => f.cell === cell)?.shape;
    expect(at(START)).toBe(0);
    expect(at(cellAt(1, 2))).toBe(2); // brazo hacia abajo
    expect(at(cellAt(1, 3))).toBe(6); // punta hacia abajo
    expect(at(cellAt(3, 1))).toBe(8); // punta hacia la derecha
  });

  it('un ladrillo pegado a la bomba recibe la punta', () => {
    const m = newMatch();
    m.field.grid[cellAt(2, 1)] = Cell.Brick;
    expect(flameCells(m.field.grid, START, 3)).toContainEqual({ cell: cellAt(2, 1), shape: 8 });
  });
});

describe('enemigos y mapas', () => {
  it('la campaña trae enemigos distintos y siempre más lentos que tú', () => {
    for (let seed = 0; seed < 30; seed++) {
      const m = new Match({ mode: 'coop', seed, theme: 'snow', density: 0, items: [], players: [{ slot: 1 }] });
      const enemies = m.fighters.filter((f) => f.bot);
      expect(new Set(enemies.map((f) => f.enemy)).size).toBe(enemies.length);
      for (const f of enemies) expect(f.speed).toBeLessThan(p(m).speed);
      expect(m.snapshot().f.filter((f) => f.t)).toHaveLength(enemies.length);
    }
  });

  it('al acabarse los ladrillos recorre los cuatro mapas', () => {
    const m = newMatch();
    const seen = new Set([m.theme]);
    for (let i = 0; i < THEMES.length - 1; i++) {
      m.field.grid = m.field.grid.map((c) => (c === Cell.Brick ? Cell.Empty : c));
      run(m, 1);
      seen.add(m.theme);
    }
    expect(seen.size).toBe(THEMES.length);
  });
});

describe('guerra de 8', () => {
  const eight = Array.from({ length: 8 }, (_, i) => ({ slot: i + 1, team: ((i % 2) + 1) as 1 | 2 }));

  it.each(['war', 'teams'] as const)('en %s caben 8, separados y con salida', (mode) => {
    for (let seed = 0; seed < 100; seed++) {
      const m = new Match({ mode, seed, theme: 'grass', density: 0.5, items: ['fire'], players: eight });
      const { cols, rows } = MODES[mode];
      const homes = m.fighters.map((f) => f.spawn);
      expect(new Set(homes).size).toBe(8);
      for (const a of homes) {
        expect(m.field.grid[a]).toBe(Cell.Empty);
        for (const b of homes) if (a !== b) expect(Math.abs(colOf(a) - colOf(b)) + Math.abs(rowOf(a) - rowOf(b))).toBeGreaterThanOrEqual(3);
        // en cada salida, o a un par de pasos, se puede poner una bomba y escapar
        const near = blast(m.field.grid, a, 2).filter((c) => m.walkable(c));
        const canEscape = near.some((from) => {
          const danger = new Set(blast(m.field.grid, from, 2));
          return pathTo(m, from, (c) => !danger.has(c)) !== null;
        });
        expect(canEscape).toBe(true);
      }
      m.field.grid.forEach((cell, i) => {
        if (colOf(i) >= cols - 1 || rowOf(i) >= rows - 1) expect(cell).toBe(Cell.Wall);
      });
    }
  });

  it('por equipos se suman los puntos y cada equipo sale de su lado', () => {
    const m = newMatch({ mode: 'teams', players: eight });
    expect(m.fighters.filter((f) => f.team === 1).every((f) => colOf(f.spawn) === 1)).toBe(true);
    expect(m.fighters.filter((f) => f.team === 2).every((f) => colOf(f.spawn) === MODES.teams.cols - 2)).toBe(true);
    for (const slot of [1, 3]) p(m, slot).score = MODES.teams.goal / 2;
    run(m, 1);
    expect(m.result).toEqual({ winner: 'red', reason: 'score' });
  });

  it('eliminar a alguien de tu equipo te quita un punto', () => {
    const m = newMatch({ mode: 'teams', players: eight });
    p(m, 1).score = 2;
    put(m, 1, cellAt(5, 7));
    bomb(m, 1);
    run(m, 1);
    put(m, 1, cellAt(9, 9));
    put(m, 3, cellAt(5, 7));
    run(m, FUSE_TICKS);
    expect(p(m, 3).alive).toBe(false);
    expect(p(m, 1).score).toBe(1);
  });

  it('gana el equipo que queda cuando el otro se va', () => {
    const m = newMatch({ mode: 'teams', players: eight });
    for (const slot of [1, 3, 5]) m.remove(slot);
    expect(m.result).toBeNull();
    m.remove(7);
    expect(m.result).toEqual({ winner: 'blue', reason: 'abandoned' });
  });
});

describe('movimiento', () => {
  it('nadie se mueve durante la cuenta atrás', () => {
    const m = new Match({ mode: 'pvp', seed: 1, theme: 'grass', density: 0, items: [], players: [{ slot: 1 }, { slot: 2 }] });
    step(m, 'right');
    run(m, 20);
    expect(p(m).from).toBe(START);
    expect(p(m).queue).toHaveLength(0);
  });

  it('avanza una casilla por paso, a su velocidad', () => {
    const m = newMatch();
    step(m, 'right');
    run(m, TILE / 4 - 1);
    expect(p(m).from).toBe(START);
    run(m, 1);
    expect(p(m).from).toBe(cellAt(2, 1));
    run(m, 30);
    expect(p(m).from).toBe(cellAt(2, 1));
  });

  it('un paso contra un muro se corrige con una época nueva', () => {
    const m = newMatch();
    const before = p(m).epoch;
    step(m, 'up');
    step(m, 'right');
    run(m, 10);
    expect(p(m).from).toBe(START);
    expect(p(m).epoch).toBe(before + 1);
    m.step(1, before, 'right');
    run(m, 10);
    expect(p(m).from).toBe(START);
  });

  it('mandar pasos de más no permite correr más rápido', () => {
    const m = newMatch();
    for (let i = 0; i < 50; i++) step(m, 'right');
    run(m, 16);
    expect(p(m).from).toBeLessThanOrEqual(cellAt(3, 1));
    expect(p(m).queue.length).toBeLessThanOrEqual(QUEUE_MAX);
  });

  it('las bombas cierran el paso, pero puedes salir de la tuya', () => {
    const m = newMatch();
    bomb(m);
    step(m, 'right');
    run(m, 10);
    expect(p(m).from).toBe(cellAt(2, 1));
    step(m, 'left');
    run(m, 10);
    expect(p(m).from).toBe(cellAt(2, 1));
  });
});

describe('bombas', () => {
  it('respeta el máximo y no acepta casillas donde no estás', () => {
    const m = newMatch();
    m.bomb(1, p(m).epoch, cellAt(5, 5));
    run(m, 1);
    expect(m.bombs).toHaveLength(0);
    bomb(m);
    step(m, 'right');
    run(m, 10);
    bomb(m);
    run(m, 1);
    expect(m.bombs).toHaveLength(1);
  });

  it('una bomba enciende a las que alcanza', () => {
    const m = newMatch();
    m.bombs.push({ cell: cellAt(5, 1), owner: 1, range: 2, at: m.tick + 5 });
    m.bombs.push({ cell: cellAt(7, 1), owner: 2, range: 2, at: m.tick + 500 });
    run(m, 5);
    expect(m.bombs).toHaveLength(0);
    expect(m.flames.some((f) => f.cell === cellAt(9, 1) && f.owner === 2)).toBe(true);
  });

  it('dos bombas a la vez no atraviesan el mismo ladrillo', () => {
    const m = newMatch();
    m.field.grid[cellAt(5, 1)] = Cell.Brick;
    m.field.grid[cellAt(6, 1)] = Cell.Brick;
    m.bombs.push({ cell: cellAt(3, 1), owner: 1, range: 4, at: m.tick + 1 });
    m.bombs.push({ cell: cellAt(4, 1), owner: 1, range: 4, at: m.tick + 1 });
    run(m, 1);
    expect(m.field.grid[cellAt(5, 1)]).toBe(Cell.Empty);
    expect(m.field.grid[cellAt(6, 1)]).toBe(Cell.Brick);
  });

  it('el objeto que destapa una explosión sobrevive a ella; la siguiente lo quema', () => {
    const m = newMatch();
    const cell = cellAt(5, 1);
    m.field.grid[cell] = Cell.Brick;
    m.field.hidden.set(cell, 'fire');
    m.bombs.push({ cell: cellAt(4, 1), owner: 1, range: 2, at: m.tick + 1 });
    run(m, 20);
    expect(m.items.get(cell)).toBe('fire');
    m.bombs.push({ cell: cellAt(4, 1), owner: 1, range: 2, at: m.tick + 1 });
    run(m, 1);
    expect(m.items.has(cell)).toBe(false);
  });
});

describe('puntos y muertes', () => {
  it('eliminar a otro suma; eliminarte a ti resta, sin bajar de cero', () => {
    const m = newMatch();
    put(m, 2, cellAt(5, 1));
    m.bombs.push({ cell: cellAt(5, 1), owner: 1, range: 1, at: m.tick + 1 });
    run(m, 1);
    expect(p(m).score).toBe(1);
    expect(p(m, 2).alive).toBe(false);
    m.bombs.push({ cell: START, owner: 1, range: 1, at: m.tick + 1 });
    run(m, 1);
    expect(p(m).score).toBe(0);
    expect(p(m).alive).toBe(false);
  });

  it('reaparece en su esquina, sin mejoras y protegido un momento', () => {
    const m = newMatch();
    put(m, 2, cellAt(5, 1));
    p(m, 2).range = 6;
    m.bombs.push({ cell: cellAt(5, 1), owner: 1, range: 1, at: m.tick + 1 });
    run(m, 1 + RESPAWN_TICKS);
    const f = p(m, 2);
    expect(f.alive).toBe(true);
    expect(f.from).toBe(f.spawn);
    expect(f.range).toBe(2);
    m.bombs.push({ cell: f.spawn, owner: 1, range: 1, at: m.tick + 1 });
    run(m, 2);
    expect(f.alive).toBe(true);
    run(m, SHIELD_TICKS);
    m.bombs.push({ cell: f.spawn, owner: 1, range: 1, at: m.tick + 1 });
    run(m, 1);
    expect(f.alive).toBe(false);
  });

  it('una bomba que elimina a dos suma dos puntos', () => {
    const m = newMatch({ players: [{ slot: 1 }, { slot: 2 }, { slot: 3 }] });
    put(m, 2, cellAt(5, 1));
    put(m, 3, cellAt(6, 1));
    m.bombs.push({ cell: cellAt(5, 1), owner: 1, range: 2, at: m.tick + 1 });
    run(m, 1);
    expect(p(m).score).toBe(2);
  });
});

describe('final de la partida', () => {
  it('gana quien llega a la meta', () => {
    const m = newMatch();
    p(m).score = MODES.pvp.goal;
    run(m, 1);
    expect(m.result).toEqual({ winner: 1, reason: 'score' });
  });

  it('al acabarse el tiempo gana el mejor', () => {
    const a = newMatch();
    p(a, 2).score = 1;
    run(a, MODES.pvp.seconds * TICK_RATE);
    expect(a.result).toEqual({ winner: 2, reason: 'time' });
  });

  it('si solo queda una persona, gana', () => {
    const m = newMatch();
    m.remove(1);
    expect(m.result).toEqual({ winner: 2, reason: 'abandoned' });
  });

  it('en campaña los enemigos no reaparecen y se gana al acabar con todos', () => {
    const m = newMatch({ mode: 'coop', players: [{ slot: 1 }] });
    for (const f of m.fighters) if (f.bot) f.alive = false;
    run(m, 1);
    expect(m.result).toEqual({ winner: 'team', reason: 'cleared' });
  });

  it('en campaña se pierde si caen todos los jugadores a la vez', () => {
    const m = newMatch({ mode: 'coop', players: [{ slot: 1 }] });
    for (const f of m.fighters) if (f.bot) f.rest = Infinity;
    for (let life = LIVES; life > 0; life--) {
      expect(m.result).toBeNull();
      expect(p(m)).toMatchObject({ alive: true, lives: life });
      p(m).shieldUntil = 0;
      m.bombs.push({ cell: START, owner: 1, range: 1, at: m.tick + 1 });
      run(m, 1);
      if (life > 1) run(m, RESPAWN_TICKS);
    }
    expect(m.result).toEqual({ winner: 'bots', reason: 'wiped' });
  });

  it('cada nivel trae más enemigos, y siempre se les puede dejar atrás', () => {
    for (const [level, count] of [[1, 2], [3, 4], [5, 6], [40, 6]]) {
      const enemies = newMatch({ mode: 'coop', players: [{ slot: 1 }], level }, false).fighters.filter((f) => f.enemy);
      expect(enemies).toHaveLength(count);
      for (const f of enemies) expect(f.speed).toBeLessThan(SPEED_BASE);
    }
  });
});

describe('muerte súbita', () => {
  const tie = () => {
    const m = newMatch({ players: [{ slot: 1 }, { slot: 2 }, { slot: 3 }] });
    p(m, 1).score = p(m, 2).score = 2;
    run(m, MODES.pvp.seconds * TICK_RATE);
    // aquí, siempre desde la primera esquina
    m.sudden!.cells = spiral(15, 11);
    return m;
  };

  it('un empate se define entre los empatados, sin reaparecer', () => {
    const m = tie();
    expect(m.result).toBeNull();
    expect(m.snapshot().sd).toBe(1);
    expect(m.fighters.map((f) => f.alive)).toEqual([true, true, false]);
    p(m, 2).shieldUntil = 0;
    m.bombs.push({ cell: p(m, 2).from, owner: 1, range: 1, at: m.tick + 1 });
    run(m, 1);
    expect(m.result).toEqual({ winner: 1, reason: 'sudden' });
    expect(p(m, 1).score).toBe(2);
  });

  it('los muros se cierran del borde al centro y siempre terminan la partida', () => {
    const m = tie();
    put(m, 2, cellAt(7, 5));
    run(m, SUDDEN_DELAY + FALL_TICKS);
    expect(m.field.grid[START]).toBe(Cell.Wall);
    expect(m.result).toEqual({ winner: 2, reason: 'sudden' });
    for (const [c, r] of [[15, 11], [19, 13]]) {
      const cells = spiral(c, r);
      expect(new Set(cells).size).toBe(cells.length);
      let free = 0;
      for (let x = 0; x < c; x++) for (let y = 0; y < r; y++) if (!isWall(x, y, c, r)) free++;
      expect(cells).toHaveLength(free);
    }
  });

  it('quien iba hacia un hueco que se cierra se queda donde estaba', () => {
    const m = tie();
    put(m, 1, cellAt(3, 5));
    put(m, 2, cellAt(2, 1));
    Object.assign(p(m, 2), { to: START, progress: 4, speed: 0 });
    run(m, SUDDEN_DELAY);
    expect(p(m, 2)).toMatchObject({ alive: true, from: cellAt(2, 1), to: cellAt(2, 1), progress: 0 });
  });
});

describe('puestos justos', () => {
  it('se sortean las salidas, y dos jugadores salen siempre de esquinas opuestas', () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const m = newMatch({ seed, shuffle: true });
      const [a, b] = m.fighters.map((f) => f.spawn);
      seen.add(a);
      expect([a, b].sort((x, y) => x - y)).toEqual([START, cellAt(13, 9)]);
    }
    expect(seen.size).toBe(2);
  });

  it('un equipo conserva los puntos de quien se va', () => {
    const m = newMatch({ mode: 'teams', players: [1, 2, 3, 4].map((i) => ({ slot: i, team: i % 2 ? 1 : 2 })) });
    p(m, 1).score = 4;
    p(m, 3).score = 5;
    m.remove(3);
    expect(m.snapshot().pts).toEqual([9, 0]);
    p(m, 1).score = 5;
    run(m, 1);
    expect(m.result).toEqual({ winner: 'red', reason: 'score' });
  });
});

describe('red', () => {
  it('los objetos escondidos no se envían', () => {
    const m = newMatch({ density: 1 }, false);
    expect(m.field.hidden.size).toBeGreaterThan(0);
    expect(m.snapshot(true).field!.items).toEqual([]);
    expect(JSON.stringify(m.snapshot(true))).not.toContain('hidden');
  });

  it('el mapa solo viaja cuando cambia', () => {
    const m = newMatch();
    expect(m.flush().field).toBeDefined();
    run(m, 1);
    expect(m.flush().field).toBeUndefined();
    bomb(m);
    run(m, 1);
    expect(m.flush().field!.bombs).toEqual([[START, 1, m.tick + FUSE_TICKS]]);
  });
});

describe('simulación con bots', () => {
  it('60 partidas completas mantienen las reglas', { timeout: 30_000 }, () => {
    let kills = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const coop = seed % 2 === 0;
      const m = new Match({
        mode: coop ? 'coop' : 'pvp',
        seed,
        theme: 'wood',
        density: 0.5,
        items: ['fire', 'bomb', 'speed'],
        players: (coop ? [1, 2] : [1, 2, 3, 4]).map((slot) => ({ slot, bot: !coop })),
      });
      for (let i = 0; i < COUNTDOWN_TICKS + (MODES.pvp.seconds + 60) * TICK_RATE && !m.result; i++) {
        m.advance();
        for (const f of m.fighters) if (f.alive) expect(m.field.grid[f.from]).toBe(Cell.Empty);
        for (const f of m.fighters) expect(m.activeBombs(f.slot)).toBeLessThanOrEqual(Math.max(f.maxBombs, 6));
        kills += (m.flush().ev ?? []).filter((e) => e.e === 'die').length;
      }
      expect(m.result).not.toBeNull();
    }
    expect(kills).toBeGreaterThan(30);
  });
});
